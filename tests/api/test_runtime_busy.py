"""API requests must not block behind a running model-backed test."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from fastapi.testclient import TestClient

from goose.app import app
from goose.core.reload import runtime_lock


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("POST", "/tooling/reload", {}),
        ("POST", "/tooling/tools/example/invoke", {"args": {}}),
    ],
)
def test_busy_runtime_returns_conflict_without_blocking(method, path, payload):
    locked = Event()
    release = Event()

    def hold_runtime():
        with runtime_lock:
            locked.set()
            assert release.wait(5)

    with ThreadPoolExecutor(max_workers=2) as pool, TestClient(app) as client:
        holder = pool.submit(hold_runtime)
        assert locked.wait(2)
        try:
            pending = pool.submit(client.request, method, path, json=payload)
            response = pending.result(timeout=2)
            assert response.status_code == 409
            assert response.json() == {"detail": "A test is running. Try again when it finishes."}
            assert client.get("/testing/runs").status_code == 200
            assert client.get("/tooling/tools").status_code == 200
        finally:
            release.set()
            holder.result(timeout=2)


def test_chat_returns_busy_without_blocking_event_loop(monkeypatch):
    import asyncio
    import json
    from types import SimpleNamespace
    from unittest.mock import Mock

    from starlette.websockets import WebSocketState

    from goose.chatting.api.streaming import stream_agent_response
    from goose.chatting.store import ConversationStore
    from goose.core.reload import reload_source_modules

    store = ConversationStore()
    conversation = store.create(agent_id="agent", agent_name="Agent")
    configured_app = SimpleNamespace(get_agent_config=lambda agent_id: {"agent": object()})
    monkeypatch.setattr("goose.chatting.api.streaming.get_store", lambda: store)
    monkeypatch.setattr("goose.chatting.api.streaming.GooseConfig", lambda: SimpleNamespace(goose_app=configured_app))
    reload_modules = Mock(wraps=reload_source_modules)
    monkeypatch.setattr("goose.core.reload._reload_source_modules", lambda **kwargs: None)
    monkeypatch.setattr("goose.chatting.api.streaming.reload_source_modules", reload_modules)
    locked = Event()
    release = Event()
    events = []

    class WebSocket:
        client_state = WebSocketState.CONNECTED

        async def send_text(self, text):
            events.append(json.loads(text))

    def hold_runtime():
        with runtime_lock:
            locked.set()
            assert release.wait(5)

    async def send_message():
        await stream_agent_response(WebSocket(), conversation, "Hello")
        # The event loop is still usable while the test worker holds the runtime.
        await asyncio.sleep(0)
        assert not release.is_set()

    with ThreadPoolExecutor(max_workers=2) as pool:
        holder = pool.submit(hold_runtime)
        assert locked.wait(2)
        try:
            pool.submit(asyncio.run, send_message()).result(timeout=2)
        finally:
            release.set()
            holder.result(timeout=2)

    reload_modules.assert_not_called()
    assert events == [{"type": "error", "data": {"message": "A test is running. Try again when it finishes."}}]
    assert store.get(conversation.id).messages == []
