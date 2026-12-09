"""Model configuration shared by example agents and Goose validators."""

from __future__ import annotations

import os
from typing import Literal

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_openrouter import ChatOpenRouter


def resolve_model(
    model: BaseChatModel | str | None = None,
    *,
    role: Literal["agent", "validator"] = "validator",
) -> BaseChatModel | str:
    """Resolve an explicit model or the provider and role-specific environment settings.

    Explicit model objects and ordinary LangChain model strings are preserved.
    Use ``openrouter:provider/model`` for an explicit OpenRouter model.
    Environment defaults use GOOSE_MODEL_PROVIDER and GOOSE_AGENT_MODEL or
    GOOSE_VALIDATOR_MODEL. OpenRouter credentials always come from OPENROUTER_API_KEY.
    """
    if isinstance(model, BaseChatModel):
        return model
    provider = "openai"
    if model is None:
        provider = os.getenv("GOOSE_MODEL_PROVIDER", "openai").strip().lower()
        if provider not in {"openai", "openrouter"}:
            raise ValueError("GOOSE_MODEL_PROVIDER must be openai or openrouter")
        default_model = "gpt-4o-mini"
        if provider == "openrouter":
            default_model = "openai/gpt-4o-mini"
        model = os.getenv(f"GOOSE_{role.upper()}_MODEL", default_model).strip()
    if model.startswith("openrouter:"):
        provider = "openrouter"
        model = model.removeprefix("openrouter:")
    if not model:
        raise ValueError("Model name must not be empty")
    if provider == "openrouter":
        if not os.getenv("OPENROUTER_API_KEY", "").strip():
            raise ValueError("Set OPENROUTER_API_KEY to use OpenRouter")
        return ChatOpenRouter(model=model)
    return model
