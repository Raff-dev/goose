from __future__ import annotations

from langchain_core.messages import AIMessage

from goose.testing.models.messages import AgentResponse, Message


def test_standard_langchain_usage_takes_precedence():
    message = AIMessage(
        content="ok",
        usage_metadata={"input_tokens": 12, "output_tokens": 5, "total_tokens": 17},
        response_metadata={"token_usage": {"prompt_tokens": 100, "completion_tokens": 100, "total_tokens": 200}},
    )
    response = AgentResponse.from_langchain({"messages": [message, message]})
    assert response.token_usage.input_tokens == 24
    assert response.token_usage.output_tokens == 10
    assert response.token_usage.total_tokens == 34


def test_openai_response_metadata_still_supported():
    message = AIMessage(
        content="ok",
        response_metadata={"token_usage": {"prompt_tokens": 12, "completion_tokens": 5, "total_tokens": 17}},
    )
    assert Message.from_langchain_message(message).token_usage.total_tokens == 17


def test_missing_usage_is_not_invented():
    assert Message.from_langchain_message(AIMessage(content="ok")).token_usage is None
