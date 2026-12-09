from __future__ import annotations

import importlib
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from goose.app import app
from goose.testing.api.jobs.enums import JobStatus, TestStatus
from goose.testing.api.jobs.models import Job
from goose.testing.models.tests import TestDefinition

# Import the router module (not the router object) for monkeypatching
routes = importlib.import_module("goose.testing.api.router")

client = TestClient(app)


def _make_definition(name: str = "test_example") -> TestDefinition:
    def _case() -> None:  # pragma: no cover - helper used in tests
        return None

    return TestDefinition(module="pkg.tests", name=name, func=_case)


def _make_job(status: JobStatus = JobStatus.QUEUED) -> Job:
    definition = _make_definition()
    now = datetime.now(timezone.utc)
    return Job(
        id="job-1",
        status=status,
        targets=[definition],
        created_at=now,
        updated_at=now,
        results=[],
        error=None,
        test_statuses={definition.qualified_name: TestStatus.QUEUED},
    )


def test_get_tests_returns_serialized_summaries(monkeypatch) -> None:
    definitions = [_make_definition("test_alpha"), _make_definition("test_beta")]
    monkeypatch.setattr(routes, "load_from_qualified_name", lambda *args, **kwargs: definitions)

    response = client.get("/testing/tests")

    assert response.status_code == 200
    payload = response.json()
    assert [item["qualified_name"] for item in payload] == [
        "pkg.tests.test_alpha",
        "pkg.tests.test_beta",
    ]


def test_create_run_enqueues_targets(monkeypatch) -> None:
    definitions = [_make_definition()]
    job = _make_job(status=JobStatus.QUEUED)

    monkeypatch.setattr(routes, "load_from_qualified_name", lambda name: definitions)

    class DummyQueue:
        def __init__(self) -> None:
            self.targets = None

        def enqueue(self, targets):
            self.targets = targets
            return job

    dummy_queue = DummyQueue()
    monkeypatch.setattr(routes, "job_queue", dummy_queue, raising=False)

    response = client.post("/testing/runs", json={"tests": ["pkg.tests.test_example"]})

    assert response.status_code == 202
    assert dummy_queue.targets == definitions
    payload = response.json()
    assert payload["id"] == job.id
    assert payload["tests"] == [definitions[0].qualified_name]


def test_list_runs_returns_job_resources(monkeypatch) -> None:
    job = _make_job(status=JobStatus.SUCCEEDED)

    class DummyQueue:
        def list_jobs(self):
            return [job]

    monkeypatch.setattr(routes, "job_queue", DummyQueue(), raising=False)

    response = client.get("/testing/runs")

    assert response.status_code == 200
    payload = response.json()
    assert payload[0]["id"] == job.id
    assert payload[0]["status"] == JobStatus.SUCCEEDED.value


def test_get_run_returns_job(monkeypatch) -> None:
    job = _make_job(status=JobStatus.RUNNING)

    class DummyQueue:
        def get_job(self, job_id: str):
            return job if job_id == job.id else None

    monkeypatch.setattr(routes, "job_queue", DummyQueue(), raising=False)

    response = client.get(f"/testing/runs/{job.id}")

    assert response.status_code == 200
    payload = response.json()
    assert payload["id"] == job.id
    assert payload["status"] == JobStatus.RUNNING.value


def test_enqueue_next_test_while_worker_is_running(monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    from goose.core.reload import runtime_lock
    from goose.testing.api.jobs.job_queue import JobQueue
    from goose.testing.api.jobs.state import JobStore
    from goose.testing.models.tests import TestResult

    started = Event()
    release = Event()
    finished = Event()
    executions = []
    definitions = [_make_definition("test_first"), _make_definition("test_second")]
    discoveries = []

    def discover(name):
        discoveries.append(name)
        if name == definitions[0].qualified_name:
            return [definitions[0]]
        return definitions

    def execute(definition):
        with runtime_lock:
            executions.append(definition.name)
            if definition.name == "test_first":
                started.set()
                assert release.wait(5)
            return TestResult(definition=definition, duration=0.1)

    def on_update(job):
        if job.targets[0].name == "test_second" and job.status == JobStatus.SUCCEEDED:
            finished.set()

    monkeypatch.setattr(routes, "_TEST_CATALOGUE", None)
    monkeypatch.setattr(routes, "load_from_qualified_name", discover)
    monkeypatch.setattr("goose.testing.api.jobs.job_queue.execute_test", execute)
    queue = JobQueue(job_store=JobStore(), on_job_update=on_update)
    monkeypatch.setattr(routes, "job_queue", queue)
    with ThreadPoolExecutor(max_workers=1) as pool:
        assert client.get("/testing/tests").status_code == 200
        first = client.post("/testing/runs", json={"tests": [definitions[0].qualified_name]})
        assert first.status_code == 202
        assert started.wait(2)
        try:
            second = pool.submit(client.post, "/testing/runs", json={"tests": [definitions[1].qualified_name]}).result(
                timeout=2
            )
            assert second.status_code == 202
            assert second.json()["status"] == "queued"
            assert second.json()["test_statuses"][definitions[1].qualified_name] == "queued"
            assert client.get("/testing/tests").status_code == 200
            assert len(discoveries) == 2
            assert executions == ["test_first"]
            assert client.post("/testing/runs", json={"tests": ["missing"]}).status_code == 404
        finally:
            release.set()
        assert finished.wait(2)
        assert executions == ["test_first", "test_second"]
        assert client.get(f"/testing/runs/{second.json()['id']}").json()["status"] == "succeeded"


def test_history_summary_survives_restart_and_tracks_deletions(monkeypatch, tmp_path):
    from goose.testing.api.persistence import TestRunStore
    from goose.testing.api.schema import TestResultModel

    store = TestRunStore(tmp_path)
    name = "pkg.tests.test_example"
    passed = TestResultModel(qualified_name=name, module="pkg.tests", name="test_example", passed=True, duration=1)
    failed = passed.model_copy(update={"passed": False})
    store.add_run("first", passed)
    store.add_run("second", failed)
    last_time = store.get_runs_for_test(name)[-1].timestamp
    restored = TestRunStore(tmp_path)
    monkeypatch.setattr(routes, "test_run_store", restored)
    response = client.get("/testing/history-summary")
    assert response.status_code == 200
    summary = response.json()[name]
    assert summary["run_count"] == 2
    assert summary["passed_count"] == 1
    assert datetime.fromisoformat(summary["last_run_at"]) == last_time
    assert client.delete(f"/testing/history/{name}/1").status_code == 204
    assert client.get("/testing/history-summary").json()[name]["run_count"] == 1
    assert client.delete(f"/testing/history/{name}").status_code == 204
    assert client.get("/testing/history-summary").json() == {}
    store.add_run("third", passed)
    assert client.delete("/testing/history").status_code == 204
    assert client.get("/testing/history-summary").json() == {}


def test_targeted_run_ignores_unrelated_broken_test_module(monkeypatch, tmp_path):
    from goose.core.config import GooseConfig

    package = tmp_path / "isolated_run_suite"
    package.mkdir()
    (package / "__init__.py").write_text("")
    (package / "conftest.py").write_text("")
    (package / "test_good.py").write_text("def test_valid():\n    pass\n")
    (package / "test_broken.py").write_text("def test_broken(:\n")
    monkeypatch.syspath_prepend(str(tmp_path))
    monkeypatch.setattr(GooseConfig, "TESTS_MODULE", package.name)
    monkeypatch.setattr("goose.testing.discovery.reload_source_modules", lambda **kwargs: None)
    monkeypatch.setattr(GooseConfig, "refresh_app", lambda self: None)
    queued = []

    class DummyQueue:
        def enqueue(self, targets):
            queued.extend(targets)
            return _make_job()

    monkeypatch.setattr(routes, "job_queue", DummyQueue())
    response = client.post("/testing/runs", json={"tests": ["isolated_run_suite.test_good.test_valid"]})
    assert response.status_code == 202
    assert [test.qualified_name for test in queued] == ["isolated_run_suite.test_good.test_valid"]
