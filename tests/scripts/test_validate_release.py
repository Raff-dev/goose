"""Release input and lockfile consistency regressions."""

from __future__ import annotations

import json
import shutil
import subprocess  # nosec B404 - exercise the local release CLI with an argument list.
import sys
from pathlib import Path

import pytest


def run_validator(root: Path, version: str) -> subprocess.CompletedProcess[str]:
    """Run the same CLI used by the release workflow against fixture metadata."""
    return subprocess.run(  # nosec B603 - fixed interpreter and fixture script, no shell.
        [sys.executable, str(root / "scripts/validate_release.py"), version],
        text=True,
        capture_output=True,
        check=False,
    )


@pytest.fixture
def release_repo(tmp_path: Path) -> Path:
    """Create matching source and lockfile metadata without credentials."""
    (tmp_path / "web").mkdir()
    (tmp_path / "scripts").mkdir()
    shutil.copyfile(
        Path(__file__).resolve().parents[2] / "scripts/validate_release.py", tmp_path / "scripts/validate_release.py"
    )
    (tmp_path / "pyproject.toml").write_text('[project]\nname = "llm-goose"\nversion = "0.3.0"\n')
    (tmp_path / "uv.lock").write_text('[[package]]\nname = "llm-goose"\nversion = "0.3.0"\n')
    (tmp_path / "web/package.json").write_text(json.dumps({"name": "@llm-goose/dashboard-cli", "version": "0.3.0"}))
    (tmp_path / "web/package-lock.json").write_text(
        json.dumps({"version": "0.3.0", "packages": {"": {"version": "0.3.0"}}})
    )
    return tmp_path


def test_matching_release(release_repo: Path) -> None:
    """The selected version is accepted only when every metadata source matches."""
    assert run_validator(release_repo, "0.3.0").returncode == 0


@pytest.mark.parametrize("version", ["", "v0.3.0", "0.3.0\n", "0.3.0;echo injected", "$(id)", "0.03.0", "0.3.0rc1"])
def test_rejects_nonstable_or_shell_inputs(release_repo: Path, version: str) -> None:
    """Reject nonliteral version input before reading metadata or publishing."""
    result = run_validator(release_repo, version)
    assert result.returncode != 0
    assert "exact stable version" in result.stderr


@pytest.mark.parametrize("filename", ["pyproject.toml", "uv.lock", "web/package.json", "web/package-lock.json"])
def test_rejects_stale_version_metadata(release_repo: Path, filename: str) -> None:
    """A missed version bump in any required file stops the release."""
    path = release_repo / filename
    path.write_text(path.read_text().replace("0.3.0", "0.2.0"))
    result = run_validator(release_repo, "0.3.0")
    assert result.returncode != 0
    assert "expected 0.3.0" in result.stderr


def test_rejects_stale_npm_lock_root(release_repo: Path) -> None:
    """Check npm's nested root package version independently of the top-level version."""
    path = release_repo / "web/package-lock.json"
    data = json.loads(path.read_text())
    data["packages"][""]["version"] = "0.2.0"
    path.write_text(json.dumps(data))
    result = run_validator(release_repo, "0.3.0")
    assert result.returncode != 0
    assert "packages root" in result.stderr
