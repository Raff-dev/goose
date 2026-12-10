from __future__ import annotations

import json
from pathlib import Path

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, status  # type: ignore[import-not-found]

from goose.core.config import GooseConfig
from goose.core.reload import runtime_lock
from goose.testing.api.jobs import JobNotifier, JobQueue
from goose.testing.api.persistence import TestRunStore
from goose.testing.api.schema import JobResource, RunRequest, TestHistorySummary, TestResultModel, TestSummary
from goose.testing.discovery import load_from_qualified_name
from goose.testing.exceptions import UnknownTestError
from goose.testing.models.tests import TestDefinition, TestResult

router = APIRouter()

notifier = JobNotifier()


def _get_data_path() -> Path:
    """Return the data directory path for persisting test results."""
    config = GooseConfig()
    return config.gooseapp_dir / "data"


test_run_store = TestRunStore(_get_data_path())


def _on_result_added(job_id: str, result: TestResult) -> None:
    """Callback for when a test result is added - persists to disk."""
    result_model = TestResultModel.from_result(result)
    test_run_store.add_run(job_id, result_model)


job_queue = JobQueue(on_job_update=notifier.publish, on_result_added=_on_result_added)


# Replace snapshots atomically; queued tests reload their source in the worker.
_TEST_CATALOGUE: tuple[TestDefinition, ...] | None = None


def _get_test_catalogue() -> tuple[TestDefinition, ...]:
    """Refresh while idle; serve the last complete discovery during execution."""
    global _TEST_CATALOGUE  # pylint: disable=global-statement
    if not runtime_lock.acquire(blocking=False):  # pylint: disable=consider-using-with
        if _TEST_CATALOGUE is not None:
            return _TEST_CATALOGUE
        raise HTTPException(status_code=409, detail="Tests are loading. Please retry shortly.")
    try:
        _TEST_CATALOGUE = tuple(load_from_qualified_name(GooseConfig.TESTS_MODULE))
        return _TEST_CATALOGUE
    finally:
        runtime_lock.release()


@router.get("/tests", response_model=list[TestSummary])
def get_tests() -> list[TestSummary]:
    """Return test metadata without interrupting an active test."""
    return [TestSummary.from_definition(definition) for definition in _get_test_catalogue()]


@router.post("/runs", response_model=JobResource, status_code=status.HTTP_202_ACCEPTED)
def create_run(payload: RunRequest | None = None) -> JobResource:
    """Queue known tests immediately, including while another test is running."""
    request = payload or RunRequest()
    if request.tests and runtime_lock.acquire(blocking=False):  # pylint: disable=consider-using-with
        try:
            # Resolve only the requested modules; unrelated broken tests must not prevent a run.
            targets_by_name = {
                test.qualified_name: test for name in request.tests for test in load_from_qualified_name(name)
            }
            targets = list(targets_by_name.values())
        finally:
            runtime_lock.release()
        return JobResource.from_job(job_queue.enqueue(targets))

    if request.tests:
        # Discovery mutates shared fixtures, so use the last complete snapshot while busy.
        if _TEST_CATALOGUE is None:
            raise HTTPException(status_code=409, detail="Tests are loading. Please retry shortly.")
        catalogue = _TEST_CATALOGUE
        targets = []
        seen: set[str] = set()
        for name in request.tests:
            matches = [
                test for test in catalogue if test.qualified_name == name or test.qualified_name.startswith(f"{name}.")
            ]
            if not matches:
                raise UnknownTestError(f"Could not resolve qualified name: {name!r}")
            for test in matches:
                if test.qualified_name not in seen:
                    targets.append(test)
                    seen.add(test.qualified_name)
    else:
        targets = list(_get_test_catalogue())
    return JobResource.from_job(job_queue.enqueue(targets))


@router.get("/runs", response_model=list[JobResource])
def list_runs() -> list[JobResource]:
    """Return snapshots for all known execution jobs."""

    jobs = job_queue.list_jobs()
    return [JobResource.from_job(job) for job in jobs]


@router.get("/runs/{job_id}", response_model=JobResource)
def get_run(job_id: str) -> JobResource:
    """Return status details for a single execution job."""

    job = job_queue.get_job(job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    return JobResource.from_job(job)


@router.websocket("/ws/runs")
async def runs_stream(websocket: WebSocket) -> None:
    """Stream job updates to connected clients."""

    await websocket.accept()
    queue = notifier.subscribe()
    try:
        snapshot = job_queue.list_jobs()
        payload = {
            "type": "snapshot",
            "jobs": [JobResource.from_job(job).model_dump(mode="json") for job in snapshot],
        }
        await websocket.send_text(json.dumps(payload))

        while True:
            job_snapshot = await queue.get()
            job_resource = JobResource.from_job(job_snapshot)
            await websocket.send_text(json.dumps({"type": "job", "job": job_resource.model_dump(mode="json")}))
    except WebSocketDisconnect:
        pass
    finally:
        notifier.unsubscribe(queue)


@router.get("/history", response_model=dict[str, TestResultModel])
def get_history() -> dict[str, TestResultModel]:
    """Return the latest result for each test from persisted history."""
    return test_run_store.get_latest_results()


@router.get("/history/{qualified_name:path}", response_model=list[TestResultModel])
def get_test_history(qualified_name: str) -> list[TestResultModel]:
    """Return all historical results for a specific test, oldest first."""
    runs = test_run_store.get_runs_for_test(qualified_name)
    return [run.result for run in runs]


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
def clear_history() -> None:
    """Clear all persisted test run history."""
    test_run_store.clear()


@router.delete("/history/{qualified_name:path}/{index}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test_run(qualified_name: str, index: int) -> None:
    """Delete a specific run by index (0-based, oldest first)."""
    success = test_run_store.delete_run_at_index(qualified_name, index)
    if not success:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Run not found")


@router.delete("/history/{qualified_name:path}", status_code=status.HTTP_204_NO_CONTENT)
def clear_test_history(qualified_name: str) -> None:
    """Clear all history for a specific test."""
    test_run_store.clear_test_history(qualified_name)


__all__ = ["router"]


@router.get("/history-summary", response_model=dict[str, TestHistorySummary])
def get_history_summary() -> dict[str, TestHistorySummary]:
    """Summarize persisted results in one request for the test table."""
    summaries: dict[str, TestHistorySummary] = {}
    for run in test_run_store.get_all_runs():
        summary = summaries.setdefault(run.result.qualified_name, TestHistorySummary())
        summary.run_count += 1
        summary.passed_count += int(run.result.passed)
        if summary.last_run_at is None or run.timestamp > summary.last_run_at:
            summary.last_run_at = run.timestamp
    return summaries
