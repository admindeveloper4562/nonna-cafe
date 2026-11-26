#!/usr/bin/env python3
"""NONNA baseline verification utility v0.1.0 (standard library only)."""
import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1] / "docs" / "baseline" / "0.1.0"
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
expected = {
    "00-PROJECT_CHARTER.md": "ce77aa4f7f8e6982648fcdc1fcd2fcdfc3a307d50560c9b972ddb0f2ed443a60",
    "01-GOVERNANCE.md": "edc977d81f3c541905915a52ab927226687775631a32af55acc613f32aee092c",
    "02-PRD.md": "82a4bee1b192147fc299a51812c05bf24421b29f3d4d2762db15ca5bf3feffb0",
    "03-ARCHITECTURE.md": "3b371cb57b7f649500d2507d593089013266e84b059f2fa702a2119d7adca46b",
    "04-TECHNICAL.md": "d85b9bfe98b1e4c08c410d54ba6cd494fe18a871b38dbcb478d9a5db9b0087d2",
    "05-API_DATA.md": "1b69b9bd8b35763ca8ac975c356714b854d7a5fbfeb5064d5666f37aaab31bc3",
    "06-DESIGN_MOTION_LOCALIZATION.md": "8c978d042e542839daff1141a9ffb9eca1511be949aca771b0d2146b9748222a",
    "07-MEDIA.md": "80d8530751a24a95938b14b95a673a91cf4ab7beaf1770dba1686743c935c9c7",
    "08-SECURITY_PRIVACY.md": "d6b4af93566dd72a65f9326f2a3c68d0071544dd5cb9c61824ee11e4212da926",
    "09-QA_RELEASE_RECOVERY_IPAD.md": "072060c40deb8677e0f0ba4d37306b46825fc6baa4993c70e34d8af5ff2f225d",
    "10-MARKETING_BI.md": "6d9cb9777f4a93ff191247fa59d3c16a4b3b89d39b98aebcba55b292a352bc79",
    "11-DELIVERY_AGENT_ACCEPTANCE.md": "901d256c1d55baf2b3970a41c81f40bfb3e2dbf1eb5a96c60c6c1b295320e8a5",
}
errors = []
if manifest.get("specification_version") != "0.1.0":
    errors.append("Incorrect specification version")
entries = {e["path"]: e for e in manifest["files"]}
if set(entries) != set(expected):
    errors.append("Unexpected document inventory")
for filename, digest in expected.items():
    path = root / filename
    if not path.is_file():
        errors.append(f"Missing: {filename}")
        continue
    data = path.read_bytes()
    entry = entries.get(filename, {})
    if hashlib.sha256(data).hexdigest() != digest:
        errors.append(f"Frozen content changed: {filename}")
    if entry.get("sha256") != digest or entry.get("bytes") != len(data):
        errors.append(f"Manifest mismatch: {filename}")
    if entry.get("document_version") != "0.1.0":
        errors.append(f"Document version mismatch: {filename}")
if set(p.name for p in root.glob("*.md")) != set(expected) | {"INDEX.md"}:
    errors.append("Unexpected Markdown files in frozen directory")
if errors:
    print("\n".join(errors), file=sys.stderr)
    sys.exit(1)
print(f"Verified {len(expected)} frozen documents, baseline v0.1.0.")
