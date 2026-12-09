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
        ("GET", "/testing/tests", None),
        ("POST", "/testing/runs", {}),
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
