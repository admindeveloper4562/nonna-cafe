#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
tool_root="$repo_root/.local/cloud/ai-tools"

bash -n scripts/setup-ai-tools.sh scripts/run-ai-mcp.sh scripts/run-ai-hook.sh
python3 - "$repo_root" "$tool_root" <<'PY'
import json
import os
import pathlib
import select
import subprocess
import sys
import tempfile
import time
import tomllib

root = pathlib.Path(sys.argv[1])
tool_root = pathlib.Path(sys.argv[2])
expected = {"context-mode": "2.2.4"}

skills = {
    "ponytail": root / ".agents/skills/ponytail/SKILL.md",
    "context-efficient": root / ".agents/skills/context-efficient/SKILL.md",
    "semantic-development": root / ".agents/skills/semantic-development/SKILL.md",
}
for name, path in skills.items():
    assert path.is_file(), f"Missing repository skill: {name}"
    assert f"name: {name}" in path.read_text(), f"Skill metadata mismatch: {name}"
ponytail_blob = subprocess.check_output(
    ["git", "hash-object", str(skills["ponytail"])], cwd=root, text=True,
).strip()
assert ponytail_blob == "d64edd32265ba21cbf5270158f04e97d96925f27", "Ponytail skill differs from the reviewed official source snapshot"
assert (root / ".agents/skills/ponytail/LICENSE").is_file(), "Ponytail MIT license notice is missing"

package = json.loads((root / "tooling/ai-tools/package.json").read_text())
lock = json.loads((root / "tooling/ai-tools/package-lock.json").read_text())
assert package["dependencies"] == expected, "Pinned npm package metadata changed"
assert lock["packages"][""]["dependencies"] == expected, "npm lock direct dependencies changed"
installed = json.loads((tool_root / "npm/node_modules/context-mode/package.json").read_text())
assert installed["version"] == expected["context-mode"], "context-mode is not installed at the pinned version"

config = tomllib.loads((root / ".codex/config.toml").read_text())
servers = config["mcp_servers"]
assert {"context_mode", "serena"} <= servers.keys(), "Project MCP registrations are missing"
for name in ("context_mode", "serena"):
    assert servers[name]["command"] == "bash"
    assert servers[name]["args"][0] == "scripts/run-ai-mcp.sh"
hooks = json.loads((root / ".codex/hooks.json").read_text())["hooks"]
expected_events = {"PostToolUse", "PreToolUse", "SessionStart", "UserPromptSubmit"}
assert set(hooks) == expected_events, "Context-mode Codex hook events changed"
for event in expected_events:
    handlers = hooks[event]
    assert handlers and all(
        hook.get("type") == "command"
        and hook.get("command") == "bash scripts/run-ai-hook.sh"
        and hook.get("timeout") == 5
        for handler in handlers for hook in handler["hooks"]
    ), f"Unexpected hook command for {event}"
for event in ("PostToolUse", "PreToolUse"):
    assert hooks[event][0]["matcher"] == "^(Bash|apply_patch|mcp__context_mode__ctx_.*)$"

project = (root / ".serena/project.yml").read_text()
for pinned in ("typescript_version: \"5.9.3\"", "typescript_language_server_version: \"5.1.3\"",
               "basedpyright_version: \"1.39.9\"", "bash_language_server_version: \"5.6.0\""):
    assert pinned in project, f"Serena language-server pin is missing: {pinned}"

print("Repository skill metadata: Ponytail (pinned official blob), context-efficient, semantic-development")
print("npm package: context-mode 2.2.4")
print("Project MCP config: context-mode and Serena")
print("Serena language-server pins: TypeScript 5.9.3 / 5.1.3, BasedPyright 1.39.9, Bash 5.6.0")
print("Codex project hooks: reviewed context-mode 2.2.4; four events use the isolated repository runner")

hook_payloads = [
    {"hook_event_name": "SessionStart", "cwd": str(root)},
    {"hook_event_name": "UserPromptSubmit", "cwd": str(root), "prompt": "non-secret hook verification probe"},
    {"hook_event_name": "PreToolUse", "cwd": str(root), "tool_name": "Bash", "tool_input": {"command": "printf non-secret-hook-probe"}},
    {"hook_event_name": "PostToolUse", "cwd": str(root), "tool_name": "Bash", "tool_input": {"command": "printf non-secret-hook-probe"}, "tool_response": {"output": "non-secret-hook-probe", "exit_code": 0}},
]
hook_env = {
    "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
    "GH_TOKEN": "test-only-secret-isolation-sentinel",
    "CLOUDFLARE_API_TOKEN": "test-only-secret-isolation-sentinel",
}
for payload in hook_payloads:
    result = subprocess.run(
        ["bash", "scripts/run-ai-hook.sh"], cwd=root,
        input=json.dumps(payload), text=True, stdout=subprocess.PIPE,
        stderr=subprocess.PIPE, env=hook_env, timeout=15,
    )
    assert result.returncode == 0, f"Context-mode hook failed for {payload['hook_event_name']}: {result.stderr[-500:]}"
    assert "test-only-secret-isolation-sentinel" not in result.stdout + result.stderr, "Hook exposed its parent-environment sentinel"
print("Context-mode lifecycle hooks: SessionStart, UserPromptSubmit, PreToolUse and PostToolUse payloads passed; parent environment stripped")

os.environ["NONNA_AI_VERIFY_SENTINEL"] = "non-secret-environment-probe"

def start(server):
    stderr = tempfile.TemporaryFile()
    process = subprocess.Popen(
        ["bash", "scripts/run-ai-mcp.sh", server],
        cwd=root,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=stderr,
        text=True,
        bufsize=1,
    )
    sequence = 0

    def request(method, params=None, timeout=180):
        nonlocal sequence
        sequence += 1
        request_id = sequence
        message = {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params or {}}
        process.stdin.write(json.dumps(message) + "\n")
        process.stdin.flush()
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            ready, _, _ = select.select([process.stdout], [], [], max(0, deadline - time.monotonic()))
            if not ready:
                break
            line = process.stdout.readline()
            if not line:
                break
            response = json.loads(line)
            if response.get("id") == request_id:
                if "error" in response:
                    raise RuntimeError(f"{server} {method} failed: {response['error']}")
                return response.get("result", {})
        stderr.seek(0)
        detail = stderr.read().decode("utf-8", "replace")[-1800:]
        raise RuntimeError(f"{server} {method} timed out or closed. Server log tail:\n{detail}")

    def notify(method):
        process.stdin.write(json.dumps({"jsonrpc": "2.0", "method": method, "params": {}}) + "\n")
        process.stdin.flush()

    initialized = request("initialize", {
        "protocolVersion": "2025-03-26",
        "capabilities": {},
        "clientInfo": {"name": "nonna-ai-toolkit-verifier", "version": "1"},
    })
    notify("notifications/initialized")
    return process, request, initialized

def stop(process):
    process.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)

process, request, _ = start("context-mode")
try:
    names = {tool["name"] for tool in request("tools/list").get("tools", [])}
    assert {"ctx_execute", "ctx_search", "ctx_index"} <= names, "context-mode tools were not exposed"
    result = request("tools/call", {
        "name": "ctx_execute",
        "arguments": {
            "language": "shell",
            "code": 'if [ -n "${NONNA_AI_VERIFY_SENTINEL:-}" ] || [ -n "${GH_TOKEN:-}" ] || [ -n "${CLOUDFLARE_API_TOKEN:-}" ]; then exit 9; fi; printf context-mode-execution-ok',
            "timeoutMs": 10000,
        },
    }, timeout=30)
    text = "\n".join(item.get("text", "") for item in result.get("content", []))
    assert not result.get("isError") and "context-mode-execution-ok" in text, "context-mode execution failed"
    print("MCP handshake/tools: context-mode available; bounded command and environment-isolation check passed")
finally:
    stop(process)

process, request, initialized = start("serena")
try:
    names = {tool["name"] for tool in request("tools/list").get("tools", [])}
    assert {"find_symbol", "find_referencing_symbols", "replace_symbol_body"} <= names, "Serena symbol tools were not exposed"
    assert initialized.get("serverInfo", {}).get("version") == "2.1.0", "Unexpected Serena MCP version"
    result = request("tools/call", {
        "name": "find_symbol",
        "arguments": {
            "name_path_pattern": "formatEmployeeId",
            "relative_path": "src/modules/employee-id.ts",
            "include_body": False,
        },
    }, timeout=180)
    text = "\n".join(item.get("text", "") for item in result.get("content", []))
    assert not result.get("isError") and "formatEmployeeId" in text, f"Serena symbol lookup failed: {text[:500]}"
    print("MCP handshake/tools: Serena 2.1.0 symbol search resolved src/modules/employee-id.ts")
finally:
    stop(process)
PY

if [[ -f .agents/skills/ponytail/SKILL.md ]]; then
  printf 'Ponytail repository skill: discovered.\n'
else
  printf 'Ponytail repository skill: pending reviewed source snapshot.\n'
fi
