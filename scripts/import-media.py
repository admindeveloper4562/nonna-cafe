#!/usr/bin/env python3
"""Validate the private production archive, then copy featured derivatives to local R2."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "src/media/manifest.json"
ARCHIVE_NAME = "NONNA-MEDIA-PRODUCTION-v0.1.0.zip"
LOCAL_BUCKET = "nonna-media-local"
CHUNK_SIZE = 1024 * 1024


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        while chunk := stream.read(CHUNK_SIZE):
            digest.update(chunk)
    return digest.hexdigest()


def safe_relative_path(value: str) -> str:
    path = PurePosixPath(value)
    if path.is_absolute() or ".." in path.parts or "\\" in value or not value:
        raise ValueError(f"Unsafe archive path: {value!r}")
    return path.as_posix()


class ArchiveSource:
    def __init__(self, source: Path):
        self.source = source
        self.zip: ZipFile | None = None
        self.prefix = ""
        if source.is_file():
            self.zip = ZipFile(source)
            names = [name for name in self.zip.namelist() if name.endswith("/manifest.json")]
            if len(names) != 1:
                raise ValueError("ZIP must contain exactly one root manifest.json")
            self.prefix = names[0][: -len("manifest.json")]
            self.root_files = {
                safe_relative_path(name[len(self.prefix) :])
                for name in self.zip.namelist()
                if name.startswith(self.prefix) and not name.endswith("/")
            }
        elif source.is_dir():
            self.root = source
            paths = list(source.rglob("*"))
            if any(path.is_symlink() for path in paths):
                raise ValueError("Extracted media folders must not contain symlinks")
            self.root_files = {p.relative_to(source).as_posix() for p in paths if p.is_file()}
        else:
            raise FileNotFoundError(source)

    def read(self, relative_path: str) -> bytes:
        relative_path = safe_relative_path(relative_path)
        if self.zip:
            return self.zip.read(self.prefix + relative_path)
        return (self.root / relative_path).read_bytes()

    def stream_hash(self, relative_path: str) -> str:
        digest = hashlib.sha256()
        if self.zip:
            stream = self.zip.open(self.prefix + relative_path)
        else:
            stream = (self.root / relative_path).open("rb")
        with stream:
            while chunk := stream.read(CHUNK_SIZE):
                digest.update(chunk)
        return digest.hexdigest()

    def close(self) -> None:
        if self.zip:
            self.zip.close()


def default_source() -> Path:
    archive = Path.home() / "Downloads" / ARCHIVE_NAME
    extracted = Path.home() / "dev/nonna-private/media"
    if archive.is_file():
        return archive
    if extracted.is_dir() and (extracted / "manifest.json").is_file():
        return extracted
    raise FileNotFoundError(
        f"Media archive not found. Checked {archive} and {extracted}; "
        "pass --source or set NONNA_MEDIA_SOURCE to a validated archive or extracted folder."
    )


def validate(source: ArchiveSource, manifest: dict) -> dict[str, bytes]:
    checksums: dict[str, str] = {}
    for line in source.read("SHA256SUMS").decode("utf-8").splitlines():
        if not line.strip():
            continue
        digest, relative = line.split(None, 1)
        relative = safe_relative_path(relative.lstrip("* "))
        if not re.fullmatch(r"[a-fA-F0-9]{64}", digest) or relative in checksums:
            raise ValueError(f"Invalid or duplicate SHA256SUMS record: {line}")
        checksums[relative] = digest.lower()

    expected_files = set(checksums) | {"SHA256SUMS"}
    if source.root_files != expected_files:
        missing = sorted(expected_files - source.root_files)[:3]
        extra = sorted(source.root_files - expected_files)[:3]
        raise ValueError(f"Archive inventory differs from SHA256SUMS; missing={missing}, extra={extra}")

    for index, (relative, expected) in enumerate(checksums.items(), start=1):
        if source.stream_hash(relative) != expected:
            raise ValueError(f"SHA-256 mismatch: {relative}")
        if index % 100 == 0:
            print(f"Validated {index}/{len(checksums)} archive files…")

    archived_manifest = json.loads(source.read("manifest.json"))
    if archived_manifest.get("asset_archive_version") != manifest["archiveVersion"]:
        raise ValueError("Archive version does not match the checked-in typed manifest")
    if archived_manifest.get("selected_count") != manifest["collectionSelectedCount"]:
        raise ValueError("Selected-photo count does not match the archive manifest")
    if len(archived_manifest.get("assets", [])) != manifest["collectionSelectedCount"]:
        raise ValueError("Archive manifest selected-photo inventory is incomplete")

    expected_derivatives: dict[str, dict] = {}
    for asset in archived_manifest["assets"]:
        for derivative in asset.get("outputs", []):
            expected_derivatives[derivative["path"]] = derivative

    selected: dict[str, bytes] = {}
    keys: set[str] = set()
    for asset in manifest["assets"]:
        source_asset = next(
            (item for item in archived_manifest["assets"] if item["asset_id"] == asset["sourceAssetId"]),
            None,
        )
        if not source_asset or not asset["sourceAssetId"].endswith(asset["id"]):
            raise ValueError(f"Selected asset missing from archive: {asset['id']}")
        if source_asset["source_sha256"] != asset["source"]["sha256"]:
            raise ValueError(f"Source-image provenance changed: {asset['id']}")
        if source_asset["source_post_url"] != asset["source"]["postUrl"]:
            raise ValueError(f"Source attribution changed: {asset['id']}")
        for derivative in asset["derivatives"]:
            path = safe_relative_path(derivative["sourcePath"])
            if not path.startswith(("web/", "web-avif/")):
                raise ValueError(f"Non-display asset is not importable: {path}")
            record = expected_derivatives.get(path)
            if not record:
                raise ValueError(f"Derivative is not in the source asset record: {path}")
            for key in ("width", "height", "bytes", "sha256"):
                if record[key] != derivative[key]:
                    raise ValueError(f"Derivative {key} changed for {path}")
            if path not in checksums or checksums[path] != derivative["sha256"]:
                raise ValueError(f"Derivative is not checksum-verified: {path}")
            if derivative["key"] in keys:
                raise ValueError(f"Duplicate R2 object key: {derivative['key']}")
            keys.add(derivative["key"])
            selected[derivative["key"]] = source.read(path)
            if len(selected[derivative["key"]]) != derivative["bytes"]:
                raise ValueError(f"Derivative size changed for {path}")
    return selected


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=None, help="ZIP archive or extracted archive directory")
    parser.add_argument("--validate-only", action="store_true", help="verify source and metadata without writing local R2")
    args = parser.parse_args()

    try:
        source_path = args.source or (Path(os.environ["NONNA_MEDIA_SOURCE"]) if "NONNA_MEDIA_SOURCE" in os.environ else default_source())
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        source = ArchiveSource(source_path)
        try:
            files = validate(source, manifest)
            if source.zip and sha256_file(source.source) != manifest["archiveSha256"]:
                raise ValueError("ZIP file SHA-256 differs from the checked-in archive record")
        finally:
            source.close()

        decision = (ROOT / manifest["rightsDecision"]).read_text(encoding="utf-8")
        if "The sponsor explicitly confirmed" not in decision or "publication acceptance" not in decision:
            raise ValueError("Sponsor authorization decision is missing or incomplete")

        print(f"Validated {len(files)} responsive AVIF/WebP derivatives for {len(manifest['assets'])} featured photos.")
        if args.validate_only:
            print("Validation only; no R2 objects were written.")
            return 0

        wrangler = ROOT / "node_modules/.bin/wrangler"
        if not wrangler.exists():
            raise FileNotFoundError("Wrangler is missing; run npm ci before importing local media.")
        imported = 0
        total = len(files)
        for key, contents in files.items():
            content_type = "image/avif" if key.endswith(".avif") else "image/webp"
            command = [
                str(wrangler), "--config", str(ROOT / "wrangler.jsonc"),
                "r2", "object", "put", f"{LOCAL_BUCKET}/{key}", "--pipe", "--local",
                "--content-type", content_type,
                "--cache-control", "public, max-age=3600",
            ]
            for attempt in range(3):
                result = subprocess.run(command, input=contents, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
                if result.returncode == 0:
                    break
                error = result.stderr.decode("utf-8", errors="replace").strip()
                if attempt == 2:
                    raise RuntimeError(f"Local R2 write failed for {key} after 3 attempts: {error}")
                print(f"Retrying local R2 write ({attempt + 2}/3): {key}", file=sys.stderr)
            imported += 1
            print(f"Imported {imported}/{total} local display derivatives.")
        print(f"Imported {imported} display derivatives to local R2 bucket {LOCAL_BUCKET}; no remote option was used.")
        return 0
    except Exception as error:
        print(f"Media import failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
