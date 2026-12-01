# AI development toolkit

Updated: 2026-12-01

## Setup

Run **bash scripts/codex-cloud-setup.sh** as the reusable Cloud install command. It validates the repository's Node/npm pins, installs the app lockfile, then installs the AI tools. **bash scripts/cloud-setup.sh** also prepares the AI tools before the existing Cloud qualification checks. To update only the toolkit, run:

~~~sh
bash scripts/setup-ai-tools.sh
bash scripts/verify-ai-tools.sh
~~~

From an iPad, open this repository in Codex Cloud and run the setup and verification commands in its task terminal; no local computer or local credentials are needed. The commands use Cloud-managed environment access only. Runtime packages, Serena state, language-server downloads and caches stay under ignored **.local/cloud/ai-tools/**. A fresh workspace can recreate them from the committed package manifests and setup script. The application dependencies in the root **package.json** and lockfile are unchanged.

Start the app as usual with **npm run dev**. In a trusted Codex CLI project, **.codex/config.toml** registers project-scoped stdio servers. Codex loads project configuration only after the project is trusted. The current Codex Cloud agent did not expose context-mode or Serena tools in its hosted tool inventory; config registration and a local MCP handshake do not establish hosted tool availability. Use the repository fallback skills until a future task actually lists those tools.

Repository fallback skills are:

- **.agents/skills/context-efficient/SKILL.md**
- **.agents/skills/semantic-development/SKILL.md**

The tagged Ponytail plugin was available and used in this task. The repository skill at **.agents/skills/ponytail/SKILL.md** is copied from official commit **ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10** (`skills/ponytail/SKILL.md`, Git blob `d64edd32265ba21cbf5270158f04e97d96925f27`); GitHub reports the commit signature valid. Its MIT license is included. The Ponytail plugin's lifecycle hooks were not installed; this request installs only the repository skill.

## Pinned packages

| Component | Pin | License | Installation |
| --- | --- | --- | --- |
| Ponytail repository skill | commit **ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10** | MIT | `.agents/skills/ponytail/SKILL.md` and included license |
| context-mode | npm **2.2.4** | Elastic-2.0 | **tooling/ai-tools/package.json** and **package-lock.json** |
| Serena | **serena-agent==2.1.0** | GPL-3.0-or-later | uv tool, Python **3.13.5** |
| TypeScript | **5.9.3** | Apache-2.0 | Serena SolidLSP dependency |
| TypeScript language server | **5.1.3** | Apache-2.0 | Serena SolidLSP dependency |
| BasedPyright | **1.39.9** | MIT | Serena SolidLSP dependency |
| Bash language server | **5.6.0** | MIT | Serena SolidLSP dependency |
| ShellCheck | **0.10.0** | GPL-3.0-or-later | Serena SolidLSP dependency |

Language-server versions are pinned in **.serena/project.yml**; Serena's own dependency downloader places them in ignored **.local** state. Serena's LSP server versions and Python runtime are pinned separately from the application's Python 3.12 runtime.

## Security and hooks

The npm install uses **npm ci --ignore-scripts**. Serena language-server setup also sets **npm_config_ignore_scripts=true**. The owner reviewed and approved context-mode **2.2.4** hooks. The repository enables the upstream Codex hook events in **.codex/hooks.json** (PreToolUse, PostToolUse, SessionStart and UserPromptSubmit), with **scripts/run-ai-hook.sh** resolving the exact pinned local package. The wrapper uses **env -i** and shares the context-mode cache, without inheriting task credentials, proxy variables or other environment values. Serena's separate **serena-hooks** executable is installed with Serena but is not registered as a Codex lifecycle hook.

The installed Codex CLI is **0.172.0-alpha.2** and supports project hooks. Codex loads project configuration only for a trusted project; if the CLI requests hook trust, trust the reviewed project hook file through its normal hook controls. This task verified the four event payloads directly against the pinned hook with a sentinel parent environment; all returned successfully and no sentinel appeared in output. The current hosted Codex agent does not expose a lifecycle-hook status or event trace, so this is package and CLI compatibility evidence, not proof that hooks fired inside the hosted agent.

Both MCP launch commands use **scripts/run-ai-mcp.sh**, which builds an allowlisted environment with **env -i**; it excludes **GH_TOKEN**, **CLOUDFLARE_API_TOKEN**, proxy variables and other inherited secrets. The context-mode MCP server and hooks share one task-local data directory. Serena's update dashboard is disabled at launch and **SERENA_USAGE_REPORTING=false** disables its usage request. Serena runs offline after setup, using the prepared language-server cache.

Context-mode **ctx_execute** runs commands as the task user and can access files available to that user; its own “sandboxed subprocess” is not an OS security boundary. Keep Codex's normal workspace sandbox and approvals in force. Do not index **.env***, **.dev.vars***, **.local/**, private media, customer data or credentials. Serena ignores Git-ignored files plus the explicit private/config paths in **.serena/project.yml**. Its project symbol tools expose symbol retrieval and editing, while the Codex context excludes Serena's general shell and direct file editing tools.

## Verification on this branch

**bash scripts/verify-ai-tools.sh** passed:

- Repository fallback skill metadata and package lock checks.
- Project MCP configuration check for context-mode and Serena.
- Project hook configuration check against the pinned upstream context-mode manifest.
- Direct payload checks for all four Codex hook events with synthetic parent environment sentinels; hook runner returned successfully and stripped the sentinels.
- MCP initialize and **tools/list** for both local stdio servers.
- **ctx_execute** command and a non-secret environment-isolation probe. It also checked that the GitHub and Cloudflare secret variable names were absent in that subprocess; no secret values were read or transmitted.
- Serena **find_symbol** resolved **formatEmployeeId** in **src/modules/employee-id.ts**.
- Serena started the configured TypeScript, BasedPyright and Bash language servers successfully.

This verifies installed packages, local MCP protocol behavior and package hook compatibility. It does not show these servers in the current hosted Codex agent tool list or show that hook events fired in the hosted agent. The **codex mcp list** command in this task showed no user-level MCP servers; it is not evidence that project config is active in a future trusted Codex CLI session. The Codex CLI debug prompt view and hosted agent do not expose a dynamic repository skill inventory in this task; `scripts/verify-ai-tools.sh` verifies the standard `.agents/skills/*/SKILL.md` metadata and pins the Ponytail file to the official blob. Use the repository skills as files if native skill discovery is not exposed.

**npm run check** passed after the repository Cloud setup completed: specifications/release/media validation, ESLint, TypeScript, 116 unit tests, 67 grouped Playwright tests across Chromium/Firefox/WebKit, and production build. On this image, the first setup exposed missing WebKit libraries; **scripts/cloud-webkit-bundle-deps.sh** downloaded and extracted the libraries only into ignored task-local cache, the focused WebKit smoke passed (1/1), and setup passed with **PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1**. No system packages were installed. No staging or production deployment was attempted, and no production resource was changed.

## Official sources

- [Ponytail](https://github.com/DietrichGebert/ponytail)
- [Ponytail installation guide](https://github.com/DietrichGebert/ponytail/blob/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10/INSTALL.md)
- [Ponytail skill at pinned source commit](https://github.com/DietrichGebert/ponytail/blob/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10/skills/ponytail/SKILL.md)
- [context-mode](https://github.com/mksglu/context-mode)
- [context-mode Codex installation guide](https://github.com/mksglu/context-mode/blob/v2.2.4/docs/install/codex.md)
- [Serena](https://github.com/oraios/serena)
- [Serena Codex client setup](https://oraios.github.io/serena/02-usage/030_clients.html)
