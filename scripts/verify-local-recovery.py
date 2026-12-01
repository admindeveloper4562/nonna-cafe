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


def find_databases(directory: Path, table: str) -> list[Path]:
    matches = []
    for path in sorted(directory.glob("*.sqlite")):
        if path.name == "metadata.sqlite":
            continue
        with closing(connect_readonly(path)) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
                matches.append(path)
    if not matches:
        raise RuntimeError(f"Expected at least one {table} database in {directory.relative_to(ROOT)}")
    return matches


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


def get_local_r2_object(bucket: str, key: str, persist_path: Path, destination: Path) -> bool:
    result = subprocess.run(
        [str(WRANGLER), "r2", "object", "get", f"{bucket}/{key}", "--local", "--persist-to", str(persist_path), "--file", str(destination)],
        cwd=ROOT,
        text=True,
        capture_output=True,
    )
    if result.returncode == 0:
        return True
    if "The specified key does not exist." in f"{result.stdout}\n{result.stderr}":
        return False
    detail = (result.stderr or result.stdout).strip().splitlines()
    raise RuntimeError(f"Local Wrangler R2 restore check failed: {detail[-1] if detail else 'unknown error'}")


def local_r2_buckets() -> tuple[str, ...]:
    config = json.loads((ROOT / "wrangler.jsonc").read_text(encoding="utf-8"))
    buckets = tuple(item["bucket_name"] for item in config.get("r2_buckets", []) if item.get("bucket_name"))
    if not buckets:
        raise RuntimeError("The local Wrangler configuration has no R2 buckets to verify")
    return buckets


def main() -> None:
    started = time.monotonic()
    local_root = (ROOT / ".local").resolve()
    if not SOURCE.is_dir() or not SOURCE.resolve().is_relative_to(local_root):
        raise SystemExit("Run npm run test:e2e first to create the isolated synthetic .local/e2e-state.")
    if not WRANGLER.is_file():
        raise SystemExit("Wrangler is missing; restore the locked dependencies before running the recovery drill.")

    source_d1 = find_database(SOURCE / "v3/d1/miniflare-D1DatabaseObject", "d1_migrations")
    source_r2 = find_databases(SOURCE / "v3/r2/miniflare-R2BucketObject", "_mf_objects")
    source_counts = counts(source_d1, CRITICAL_TABLES)
    with closing(connect_readonly(source_d1)) as db:
        migrations = db.execute("SELECT COUNT(*) FROM d1_migrations").fetchone()[0]
        non_synthetic_users = db.execute("SELECT COUNT(*) FROM users WHERE email NOT LIKE '%@nonna.test'").fetchone()[0]
    expected_migrations = len(tuple((ROOT / "migrations").glob("*.sql")))
    if migrations != expected_migrations or non_synthetic_users:
        raise SystemExit("Source is not the current synthetic local fixture database (migration/user guard failed).")

    objects_by_database = {}
    for path in source_r2:
        with closing(connect_readonly(path)) as db:
            objects_by_database[path.name] = db.execute("SELECT key, size FROM _mf_objects ORDER BY key").fetchall()
    objects = [(name, key, size) for name, entries in objects_by_database.items() for key, size in entries]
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
        restored_r2 = find_databases(restored / "v3/r2/miniflare-R2BucketObject", "_mf_objects")
        restored_r2_by_name = {path.name: path for path in restored_r2}
        if set(restored_r2_by_name) != set(objects_by_database):
            raise RuntimeError("Restored R2 bucket database inventory differs from the source")
        check_database(source_d1, "Source D1", True)
        check_database(restored_d1, "Restored D1", True)
        for path in source_r2:
            check_database(path, f"Source R2 store {path.name}", False)
            check_database(restored_r2_by_name[path.name], f"Restored R2 store {path.name}", False)
            with closing(connect_readonly(restored_r2_by_name[path.name])) as db:
                restored_objects = db.execute("SELECT key, size FROM _mf_objects ORDER BY key").fetchall()
            if restored_objects != objects_by_database[path.name]:
                raise RuntimeError(f"Restored R2 object inventory differs from source store {path.name}")
        restored_counts = counts(restored_d1, CRITICAL_TABLES)
        if restored_counts != source_counts:
            raise RuntimeError("Restored D1 critical table counts differ from the source")
        if counts(restored_d1).get("d1_migrations") != migrations:
            raise RuntimeError("Restored D1 migration inventory differs from the source")
        if sum(counts(path).get("_mf_objects", 0) for path in restored_r2) != len(objects):
            raise RuntimeError("Restored R2 object count differs from the source")

        run_wrangler(
            "d1", "execute", "nonna-local", "--local", "--persist-to", str(restored),
            "--command", "SELECT COUNT(*) FROM reservation_requests",
        )
        verified_objects = []
        buckets = local_r2_buckets()
        object_keys = sorted({key for _, key, _ in objects})
        for bucket in buckets:
            for index, key in enumerate(object_keys):
                source_file = work / f"source-object-{bucket}-{index}"
                restored_file = work / f"restored-object-{bucket}-{index}"
                source_found = get_local_r2_object(bucket, key, SOURCE, source_file)
                restored_found = get_local_r2_object(bucket, key, restored, restored_file)
                if source_found != restored_found:
                    raise RuntimeError(f"Restored R2 object presence differs for bucket {bucket}")
                if not source_found:
                    continue
                expected_sizes = {size for _, object_key, size in objects if object_key == key}
                source_hash = sha256(source_file)
                restored_hash = sha256(restored_file)
                if source_file.stat().st_size not in expected_sizes or restored_file.stat().st_size not in expected_sizes or source_hash != restored_hash:
                    raise RuntimeError(f"Restored R2 object bytes differ for bucket {bucket}, key {key}")
                verified_objects.append({"bucket": bucket, "key": key, "bytes": source_file.stat().st_size, "sha256": source_hash})
        if len(verified_objects) != len(objects):
            raise RuntimeError("Not every synthetic source R2 object was found and byte-verified through its local bucket binding")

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
