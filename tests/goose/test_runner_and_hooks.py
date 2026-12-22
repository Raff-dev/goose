from __future__ import annotations

from unittest import mock

import pytest

from goose.testing.api.persistence import TestRunStore
from goose.testing.api.schema import TestResultModel
from goose.testing.engine import Goose
from goose.testing.errors import ToolCallValidationError
from goose.testing.hooks import TestLifecycleHooks
from goose.testing.models.messages import AgentResponse, Message, ToolCall
from goose.testing.models.tests import TestDefinition, TestResult
from goose.testing.runner import execute_test


def _definition() -> TestDefinition:
    def sample(goose: Goose):
        goose.case(query="hi", expectations=["Responded"], expected_tool_calls=None)

    return TestDefinition(module="pkg.tests", name="test_sample", func=sample)


class DummyHooks(TestLifecycleHooks):
    def __init__(self) -> None:
        super().__init__()
        self.pre_called = False
        self.post_called = False

    def pre_test(self, definition: TestDefinition) -> None:  # pylint: disable=unused-argument
        self.pre_called = True

    def post_test(self, definition: TestDefinition) -> None:  # pylint: disable=unused-argument
        self.post_called = True


def test_execute_test_runs_hooks_and_returns_result(monkeypatch):
    hooks = DummyHooks()

    class DummyGoose(Goose):
        def __init__(self):
            super().__init__(agent_query_func=lambda query: mock.Mock(tool_call_names=[]), hooks=hooks)

        def case(self, *args, **kwargs):  # type: ignore[override]
            self._test_case = mock.Mock(last_response=mock.Mock(tool_call_names=[]))

    goose_instance = DummyGoose()

    def fake_build_call_arguments(func, cache):  # pylint: disable=unused-argument
        return {"goose": goose_instance}

    def fake_extract(cache):  # pylint: disable=unused-argument
        return goose_instance

    monkeypatch.setattr("goose.testing.runner.build_call_arguments", fake_build_call_arguments)
    monkeypatch.setattr("goose.testing.runner.extract_goose_fixture", fake_extract)
    monkeypatch.setattr("goose.testing.runner.apply_autouse", lambda cache: None)

    definition = _definition()
    monkeypatch.setattr("goose.testing.runner.load_from_qualified_name", lambda name: [definition])
    result = execute_test(definition)

    assert isinstance(result, TestResult)
    assert hooks.pre_called and hooks.post_called


def test_execute_test_captures_exceptions(monkeypatch):
    def failing_test():
        raise RuntimeError("boom")

    definition = TestDefinition(module="pkg.tests", name="test_fail", func=failing_test)

    monkeypatch.setattr("goose.testing.runner.build_call_arguments", lambda func, cache: {})
    monkeypatch.setattr(
        "goose.testing.runner.extract_goose_fixture",
        lambda cache: mock.Mock(hooks=TestLifecycleHooks(), consume_test_case=lambda: None),
    )
    monkeypatch.setattr("goose.testing.runner.apply_autouse", lambda cache: None)
    monkeypatch.setattr("goose.testing.runner.load_from_qualified_name", lambda name: [definition])

    result = execute_test(definition)

    assert result.exception is not None
    assert result.error_type is not None


@pytest.mark.parametrize("kwargs", [{}, {"expectations": None}, {"expectations": []}], ids=["omitted", "none", "empty"])
def test_case_without_expectations_skips_judge_and_records_trace(tmp_path, kwargs):
    response = AgentResponse(messages=[Message(type="ai", tool_calls=[ToolCall(name="search", args={"id": 2})])])
    query = mock.Mock(return_value=response)
    goose = Goose(agent_query_func=query)
    with mock.patch("goose.testing.engine.AgentValidator") as validator:
        goose.case(query="Find item 2", expected_tool_calls=["search"], **kwargs)
        validator.assert_not_called()
    query.assert_called_once_with("Find item 2")

    result = TestResult(definition=_definition(), duration=1, test_case=goose.consume_test_case())
    TestRunStore(tmp_path).add_run("run-1", TestResultModel.from_result(result))
    store = TestRunStore(tmp_path)
    saved = store.get_latest_results()[result.name]
    assert saved.passed
    assert saved.query == "Find item 2"
    assert saved.expectations == []
    assert saved.expected_tool_calls == ["search"]
    assert saved.response == response.model_dump(mode="json")
    assert store.get_runs_for_test(result.name)[0].result == saved


def test_case_without_expectations_still_requires_tools():
    response = AgentResponse(messages=[Message(type="ai", content="hello")])
    goose = Goose(agent_query_func=lambda query: response)
    with mock.patch("goose.testing.engine.AgentValidator") as validator:
        with pytest.raises(ToolCallValidationError, match="search"):
            goose.case(query="Find item 2", expectations=[], expected_tool_calls=["search"])
        validator.assert_not_called()
    assert goose.consume_test_case().last_response is response


def test_goose_case_initializes_validator_only_during_evaluation(monkeypatch):
    validator_instance = mock.Mock()
    validator_instance.evaluate.return_value = mock.Mock(
        unmet_expectation_numbers=[],
        failure_reasons={},
        reasoning="All expectations met.",
    )
    validator_cls = mock.Mock(return_value=validator_instance)
    monkeypatch.setattr("goose.testing.engine.AgentValidator", validator_cls)

    response = AgentResponse(messages=[Message(type="ai", content="hello")])
    goose = Goose(agent_query_func=lambda query: response)

    validator_cls.assert_not_called()

    goose.case(query="hi", expectations=["Responded"], expected_tool_calls=None)
    goose.case(query="hi", expectations=[])

    validator_cls.assert_called_once_with(chat_model="gpt-4o-mini")
    validator_instance.evaluate.assert_called_once_with(agent_output=response, expectations=["Responded"])


def test_autouse_failure_is_reported_and_hooks_are_cleaned_up(monkeypatch):
    hooks = DummyHooks()
    instance = mock.Mock(hooks=hooks, consume_test_case=lambda: None)
    definition = _definition()
    monkeypatch.setattr("goose.testing.runner.load_from_qualified_name", lambda name: [definition])
    monkeypatch.setattr("goose.testing.runner.build_call_arguments", lambda func, cache: {})
    monkeypatch.setattr("goose.testing.runner.extract_goose_fixture", lambda cache: instance)
    setup = mock.Mock(side_effect=[ValueError("fixture failed"), None])
    monkeypatch.setattr("goose.testing.runner.apply_autouse", setup)
    monkeypatch.setattr("goose.testing.runner._execute", lambda definition, kwargs: None)

    failed = execute_test(definition)
    assert str(failed.exception) == "fixture failed"
    assert hooks.post_called
    assert execute_test(definition).exception is None


def test_django_setup_failure_releases_environment():
    from goose.testing.hooks import DjangoTestHooks

    hooks = DjangoTestHooks()
    with (
        mock.patch("django.test.utils.setup_test_environment") as setup,
        mock.patch("django.test.utils.setup_databases", side_effect=RuntimeError("db failed")),
        mock.patch("django.test.utils.teardown_test_environment") as teardown,
    ):
        for _ in range(2):
            with pytest.raises(RuntimeError, match="db failed"):
                hooks.pre_test(_definition())
        assert setup.call_count == teardown.call_count == 2


def test_django_flush_failure_still_releases_database_and_environment():
    from goose.testing.hooks import DjangoTestHooks

    hooks = DjangoTestHooks()
    with (
        mock.patch("django.test.utils.setup_test_environment"),
        mock.patch("django.test.utils.setup_databases", return_value=[]),
        mock.patch("django.core.management.call_command", side_effect=RuntimeError("flush failed")),
        mock.patch("django.test.utils.teardown_databases") as teardown_db,
        mock.patch("django.test.utils.teardown_test_environment") as teardown_env,
    ):
        hooks.pre_test(_definition())
        with pytest.raises(RuntimeError, match="flush failed"):
            hooks.post_test(_definition())
        hooks.post_test(_definition())
        teardown_db.assert_called_once()
        teardown_env.assert_called_once()


def test_discovery_waits_until_test_execution_finishes(monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    from goose.testing.discovery import load_from_qualified_name

    started = Event()
    release = Event()
    discovery_requested = Event()
    discovered = Event()
    definition = _definition()

    def run_test(definition):
        started.set()
        assert release.wait(5)

    def discover(name):
        discovered.set()
        return []

    def request_discovery():
        discovery_requested.set()
        return load_from_qualified_name("sample.tests")

    monkeypatch.setattr("goose.testing.runner._execute_test", run_test)
    monkeypatch.setattr("goose.testing.discovery._load_from_qualified_name", discover)
    with ThreadPoolExecutor(max_workers=2) as pool:
        running = pool.submit(execute_test, definition)
        assert started.wait(5)
        pending = pool.submit(request_discovery)
        assert discovery_requested.wait(5)
        try:
            assert not discovered.wait(0.1)
        finally:
            release.set()
        running.result(timeout=5)
        assert pending.result(timeout=5) == []
        assert discovered.is_set()


def test_validator_accepts_caller_supplied_chat_model():
    from langchain_core.language_models.fake_chat_models import FakeListChatModel

    from goose.testing.validator import AgentValidator

    model = FakeListChatModel(responses=["ok"])
    with mock.patch("goose.testing.validator.create_agent") as create:
        AgentValidator(chat_model=model)
        assert create.call_args.kwargs["model"] is model
