"""Validate the exact stable version selected for a Goose release."""

from __future__ import annotations

import argparse
import json
import re
import tomllib
from pathlib import Path


def validate_release(root: Path, version: str) -> None:
    """Reject non-stable versions or inconsistent package/lockfile metadata."""
    if not re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", version):
        raise ValueError("Release version must be an exact stable version, such as 0.3.0")

    project = tomllib.loads((root / "pyproject.toml").read_text())
    uv_lock = tomllib.loads((root / "uv.lock").read_text())
    package = json.loads((root / "web/package.json").read_text())
    npm_lock = json.loads((root / "web/package-lock.json").read_text())
    python_packages = [item for item in uv_lock["package"] if item["name"] == "llm-goose"]
    if len(python_packages) != 1:
        raise ValueError("uv.lock must contain exactly one llm-goose package")
    if project["project"]["name"] != "llm-goose" or package["name"] != "@llm-goose/dashboard-cli":
        raise ValueError("Unexpected release package name")
    versions = {
        "pyproject.toml": project["project"]["version"],
        "uv.lock": python_packages[0]["version"],
        "web/package.json": package["version"],
        "web/package-lock.json": npm_lock["version"],
        "web/package-lock.json packages root": npm_lock["packages"][""]["version"],
    }
    for source, actual in versions.items():
        if actual != version:
            raise ValueError(f"{source} declares {actual}, expected {version}")


def main() -> None:
    """Validate the repository containing this script."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    args = parser.parse_args()
    try:
        validate_release(Path(__file__).resolve().parents[1], args.version)
    except (ValueError, KeyError) as error:
        parser.error(str(error))
    print(f"Both packages and lockfiles match release {args.version}")


if __name__ == "__main__":
    main()
