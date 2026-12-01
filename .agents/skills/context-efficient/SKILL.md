---
name: context-efficient
description: Keep repository exploration and tool output small; use context-mode tools when the MCP server is actually available.
---

# Context efficient work

- Inspect the task, `AGENTS.md`, and only the files on the relevant path before editing.
- Prefer targeted `rg`, `git diff -- path`, and bounded `sed -n` output. Avoid whole-repository dumps and unbounded logs.
- Ask commands for only the needed fields; cap test output and summarize long results.
- Use context-mode search, batch, and indexed summaries only when its MCP tools are listed in the active session. Installation or project configuration alone does not mean those tools are available.
- Do not index `.env*`, `.dev.vars*`, `.local/`, `.media-private/`, private media, credentials, or customer data.
- Keep the ordinary shell and approval policy in force. Context-mode command execution runs with the host user's access; it is not an OS sandbox.
