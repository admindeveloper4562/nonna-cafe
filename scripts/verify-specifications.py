#!/usr/bin/env python3
"""Verify versioned spec baselines without changing the frozen v0.1 verifier."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASELINES = ROOT / "docs" / "baseline"


def verify_v010() -> bool:
    result = subprocess.run([sys.executable, str(ROOT / "scripts" / "verify-baseline.py")], cwd=ROOT)
    return result.returncode == 0


def verify_v020() -> bool:
    directory = BASELINES / "0.2.0"
    manifest_path = directory / "manifest.json"
    sums_path = directory / "SHA256SUMS"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("specificationVersion") != "0.2.0" or manifest.get("status") != "immutable-publication-safe-rendition":
            raise ValueError("unexpected baseline manifest version or status")
        listed = manifest["files"]
        if not isinstance(listed, list) or len(listed) != len(set(listed)):
            raise ValueError("manifest files must be a unique list")
        hashes: dict[str, str] = {}
        for line in sums_path.read_text(encoding="utf-8").splitlines():
            match = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9._-]+\.md)", line)
            if not match:
                raise ValueError(f"invalid SHA256SUMS entry: {line}")
            digest, name = match.groups()
            if name in hashes:
                raise ValueError(f"duplicate hash entry: {name}")
            hashes[name] = digest
        if set(hashes) != set(listed):
            raise ValueError("manifest file list and SHA256SUMS entries differ")
        for name, expected in hashes.items():
            candidate = directory / name
            if not candidate.is_file() or hashlib.sha256(candidate.read_bytes()).hexdigest() != expected:
                raise ValueError(f"checksum mismatch or missing file: {name}")
        for artifact in manifest.get("configurationArtifacts", []):
            candidate = (directory / artifact["path"]).resolve()
            if not candidate.is_relative_to(ROOT) or not candidate.is_file():
                raise ValueError("configuration artifact path is missing or outside the repository")
            if hashlib.sha256(candidate.read_bytes()).hexdigest() != artifact["sha256"]:
                raise ValueError(f"configuration artifact checksum mismatch: {artifact['path']}")
        allowed = set(listed) | {"manifest.json", "SHA256SUMS"}
        extra = {p.name for p in directory.iterdir() if p.is_file()} - allowed
        if extra:
            raise ValueError(f"unmanifested baseline files: {', '.join(sorted(extra))}")
        print(f"PASS specification baseline 0.2.0: {len(listed)} documents")
        return True
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
        print(f"FAIL specification baseline 0.2.0: {error}", file=sys.stderr)
        return False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", choices=("all", "0.1.0", "0.2.0"), default="all")
    version = parser.parse_args().version
    checks = []
    if version in ("all", "0.1.0"):
        checks.append(verify_v010())
    if version in ("all", "0.2.0"):
        checks.append(verify_v020())
    return 0 if all(checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
