from __future__ import annotations

from unittest import mock

import pytest
from langchain_core.language_models.fake_chat_models import FakeListChatModel

from goose.core.models import resolve_model
from goose.testing.validator import AgentValidator


@pytest.fixture(autouse=True)
def model_env(monkeypatch):
    for key in ("GOOSE_MODEL_PROVIDER", "GOOSE_AGENT_MODEL", "GOOSE_VALIDATOR_MODEL", "OPENROUTER_API_KEY"):
        monkeypatch.delenv(key, raising=False)


def test_openai_default_and_explicit_models(monkeypatch):
    assert resolve_model() == "gpt-4o-mini"
    model = FakeListChatModel(responses=["ok"])
    monkeypatch.setenv("GOOSE_MODEL_PROVIDER", "openrouter")
    assert resolve_model(model) is model
    assert resolve_model("anthropic:claude-sonnet-4-5") == "anthropic:claude-sonnet-4-5"


def test_openrouter_role_models(monkeypatch):
    monkeypatch.setenv("GOOSE_MODEL_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setenv("GOOSE_AGENT_MODEL", "vendor/agent")
    monkeypatch.setenv("GOOSE_VALIDATOR_MODEL", "vendor/judge")
    with mock.patch("goose.core.models.ChatOpenRouter") as model:
        resolve_model(role="agent")
        model.assert_called_with(model="vendor/agent")
        resolve_model()
        model.assert_called_with(model="vendor/judge")


def test_explicit_openrouter_model(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    with mock.patch("goose.core.models.ChatOpenRouter") as model:
        resolve_model("openrouter:openai/gpt-4o-mini")
        model.assert_called_once_with(model="openai/gpt-4o-mini")


def test_missing_router_key_does_not_fall_back_to_openai(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-openai-key")
    with pytest.raises(ValueError, match="OPENROUTER_API_KEY"):
        resolve_model("openrouter:openai/gpt-4o-mini")


def test_invalid_provider(monkeypatch):
    monkeypatch.setenv("GOOSE_MODEL_PROVIDER", "typo")
    with pytest.raises(ValueError, match="GOOSE_MODEL_PROVIDER"):
        resolve_model()


def test_validator_uses_resolved_model():
    model = FakeListChatModel(responses=["ok"])
    with (
        mock.patch("goose.testing.validator.resolve_model", return_value=model),
        mock.patch("goose.testing.validator.create_agent") as create,
    ):
        AgentValidator(chat_model=None)
        assert create.call_args.kwargs["model"] is model
