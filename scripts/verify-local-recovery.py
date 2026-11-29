#!/usr/bin/env python3
"""Snapshot and restore the disposable synthetic Wrangler E2E D1/R2 state."""

from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
import subprocess
import tempfile
import time
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".local/e2e-state"
EVIDENCE = ROOT / ".local/evidence/phase5/local-recovery-drill.json"
WRANGLER = ROOT / "node_modules/.bin/wrangler"
CRITICAL_TABLES = (
    "users",
    "pages",
    "menu_items",
    "reservation_requests",
    "campaigns",
    "media_asset_records",
    "analytics_events",
    "daily_metrics",
    "customer_feedback",
    "redemptions",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def connect_readonly(path: Path) -> sqlite3.Connection:
    return sqlite3.connect(f"file:{path}?mode=ro", uri=True)


def backup_sqlite(source: Path, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect_readonly(source)) as input_db, closing(sqlite3.connect(target)) as output_db:
        input_db.backup(output_db)


def copy_state_tree(source: Path, target: Path) -> None:
    for path in sorted(source.rglob("*")):
        relative = path.relative_to(source)
        destination = target / relative
        if path.is_dir():
            destination.mkdir(parents=True, exist_ok=True)
        elif path.name.endswith(("-wal", "-shm")):
            continue
        elif path.suffix == ".sqlite":
            backup_sqlite(path, destination)
        else:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, destination)


def counts(path: Path, tables: tuple[str, ...] | None = None) -> dict[str, int]:
    with closing(connect_readonly(path)) as db:
        existing = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        requested = tables or tuple(sorted(name for name in existing if not name.startswith("sqlite_")))
        result = {}
        for name in requested:
            if name not in existing:
                continue
            escaped = name.replace('"', '""')
            result[name] = db.execute(f'SELECT COUNT(*) FROM "{escaped}"').fetchone()[0]
        return result


def find_database(directory: Path, table: str) -> Path:
    candidates = [path for path in directory.glob("*.sqlite") if path.name != "metadata.sqlite"]
    matches = []
    for path in candidates:
        with closing(connect_readonly(path)) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
                matches.append(path)
    if len(matches) != 1:
        raise RuntimeError(f"Expected one {table} database in {directory.relative_to(ROOT)}; found {len(matches)}")
    return matches[0]


def check_database(path: Path, label: str, check_foreign_keys: bool) -> None:
    with closing(connect_readonly(path)) as db:
        integrity = db.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            raise RuntimeError(f"{label} failed SQLite integrity_check: {integrity}")
        if check_foreign_keys and db.execute("PRAGMA foreign_key_check").fetchone():
            raise RuntimeError(f"{label} failed foreign_key_check")


def run_wrangler(*arguments: str) -> subprocess.CompletedProcess[str]:
    result = subprocess.run([str(WRANGLER), *arguments], cwd=ROOT, text=True, capture_output=True)
    if result.returncode:
        detail = (result.stderr or result.stdout).strip().splitlines()
        raise RuntimeError(f"Local Wrangler recovery check failed: {detail[-1] if detail else 'unknown error'}")
    return result


def main() -> None:
    started = time.monotonic()
    local_root = (ROOT / ".local").resolve()
    if not SOURCE.is_dir() or not SOURCE.resolve().is_relative_to(local_root):
        raise SystemExit("Run npm run test:e2e first to create the isolated synthetic .local/e2e-state.")
    if not WRANGLER.is_file():
        raise SystemExit("Wrangler is missing; restore the locked dependencies before running the recovery drill.")

    source_d1 = find_database(SOURCE / "v3/d1/miniflare-D1DatabaseObject", "d1_migrations")
    source_r2 = find_database(SOURCE / "v3/r2/miniflare-R2BucketObject", "_mf_objects")
    source_counts = counts(source_d1, CRITICAL_TABLES)
    with closing(connect_readonly(source_d1)) as db:
        migrations = db.execute("SELECT COUNT(*) FROM d1_migrations").fetchone()[0]
        non_synthetic_users = db.execute("SELECT COUNT(*) FROM users WHERE email NOT LIKE '%@nonna.test'").fetchone()[0]
    expected_migrations = len(tuple((ROOT / "migrations").glob("*.sql")))
    if migrations != expected_migrations or non_synthetic_users:
        raise SystemExit("Source is not the current synthetic local fixture database (migration/user guard failed).")

    with closing(connect_readonly(source_r2)) as db:
        objects = db.execute("SELECT key, size FROM _mf_objects ORDER BY key").fetchall()
    if not objects:
        raise SystemExit("Synthetic R2 fixture is empty; run the local media E2E workflow before recovery verification.")

    # shortcut: this validates Miniflare's local store only; use provider-native backups before staging or production.
    with tempfile.TemporaryDirectory(prefix="nonna-recovery-", dir=ROOT / ".local") as temporary:
        work = Path(temporary)
        backup = work / "backup"
        restored = work / "restore"
        copy_state_tree(SOURCE / "v3/d1", backup / "v3/d1")
        copy_state_tree(SOURCE / "v3/r2", backup / "v3/r2")

        backup_files = []
        for path in sorted(backup.rglob("*")):
            if path.is_file():
                backup_files.append({
                    "path": path.relative_to(backup).as_posix(),
                    "bytes": path.stat().st_size,
                    "sha256": sha256(path),
                })
        if not backup_files or any(len(item["sha256"]) != 64 for item in backup_files):
            raise RuntimeError("Backup inventory or checksum generation failed")
        for item in backup_files:
            path = backup / item["path"]
            if path.stat().st_size != item["bytes"] or sha256(path) != item["sha256"]:
                raise RuntimeError(f"Backup checksum mismatch: {item['path']}")

        copy_state_tree(backup / "v3/d1", restored / "v3/d1")
        copy_state_tree(backup / "v3/r2", restored / "v3/r2")
        restored_d1 = find_database(restored / "v3/d1/miniflare-D1DatabaseObject", "d1_migrations")
        restored_r2 = find_database(restored / "v3/r2/miniflare-R2BucketObject", "_mf_objects")
        check_database(source_d1, "Source D1", True)
        check_database(restored_d1, "Restored D1", True)
        check_database(source_r2, "Source R2", False)
        check_database(restored_r2, "Restored R2", False)
        restored_counts = counts(restored_d1, CRITICAL_TABLES)
        if restored_counts != source_counts:
            raise RuntimeError("Restored D1 critical table counts differ from the source")
        if counts(restored_d1).get("d1_migrations") != migrations:
            raise RuntimeError("Restored D1 migration inventory differs from the source")
        if counts(restored_r2).get("_mf_objects") != len(objects):
            raise RuntimeError("Restored R2 object count differs from the source")

        run_wrangler(
            "d1", "execute", "nonna-local", "--local", "--persist-to", str(restored),
            "--command", "SELECT COUNT(*) FROM reservation_requests",
        )
        verified_objects = []
        for index, (key, expected_size) in enumerate(objects):
            source_file = work / f"source-object-{index}"
            restored_file = work / f"restored-object-{index}"
            run_wrangler("r2", "object", "get", f"nonna-media-local/{key}", "--local", "--persist-to", str(SOURCE), "--file", str(source_file))
            run_wrangler("r2", "object", "get", f"nonna-media-local/{key}", "--local", "--persist-to", str(restored), "--file", str(restored_file))
            source_hash = sha256(source_file)
            restored_hash = sha256(restored_file)
            if source_file.stat().st_size != expected_size or restored_file.stat().st_size != expected_size or source_hash != restored_hash:
                raise RuntimeError("Restored R2 object bytes differ from the synthetic source object")
            verified_objects.append({"key": key, "bytes": expected_size, "sha256": source_hash})

        manifest = {
            "evidenceVersion": "0.1.0",
            "scope": "local synthetic Miniflare D1/R2 only",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "sourceCodeCommit": subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, check=True, text=True, capture_output=True).stdout.strip(),
            "source": ".local/e2e-state (created by the serial Playwright harness)",
            "environmentBindings": ["nonna-local", "nonna-media-local"],
            "applicationVersion": (ROOT / "VERSION").read_text(encoding="utf-8").strip(),
            "migrationsApplied": migrations,
            "nonSyntheticDevelopmentUsers": non_synthetic_users,
            "criticalTableCounts": source_counts,
            "r2ObjectCount": len(verified_objects),
            "r2Objects": verified_objects,
            "backupFiles": backup_files,
            "checks": {
                "sha256Inventory": "passed",
                "d1IntegrityAndForeignKeys": "passed",
                "d1CriticalCountsAndWranglerRead": "passed",
                "r2IntegrityAndObjectByteRestore": "passed",
                "backupEncryption": "not used for disposable local synthetic fixture",
                "activeOrRemoteResourcesTouched": False,
            },
            "elapsedSeconds": round(time.monotonic() - started, 3),
            "productionRpoRto": "not measured",
        }
        EVIDENCE.parent.mkdir(parents=True, exist_ok=True)
        EVIDENCE.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps({
        "result": "passed",
        "scope": manifest["scope"],
        "migrationsApplied": migrations,
        "criticalTableCounts": source_counts,
        "r2ObjectCount": len(verified_objects),
        "backupFilesHashed": len(backup_files),
        "evidencePath": EVIDENCE.relative_to(ROOT).as_posix(),
        "evidenceSha256": sha256(EVIDENCE),
        "elapsedSeconds": manifest["elapsedSeconds"],
        "productionRpoRto": manifest["productionRpoRto"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
