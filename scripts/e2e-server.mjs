import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { rm } from "node:fs/promises";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");
const vite = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
const persistPath = ".local/e2e-state";
const r2RecoveryFixture = fileURLToPath(new URL("./fixtures/synthetic-r2-recovery-probe.txt", import.meta.url));
const ownerSetup = process.env.NONNA_E2E_OWNER_SETUP === "true";
const run = (args) => {
  const result = spawnSync(process.execPath, [wrangler, ...args], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

await rm(persistPath, { recursive: true, force: true });
run(["d1", "migrations", "apply", "nonna-local", "--local", "--force", "--persist-to", persistPath]);
if (ownerSetup) {
  run(["d1", "execute", "nonna-local", "--local", "--persist-to", persistPath, "--command=CREATE TABLE e2e_auth_email_sink (token_id TEXT PRIMARY KEY, message_json TEXT NOT NULL CHECK (json_valid(message_json)), created_at TEXT NOT NULL)"]);
} else {
  for (const fixture of ["0001-synthetic.sql", "0002-synthetic-menu.sql", "0003-selected-media.sql", "0004-synthetic-reservations.sql", "0005-synthetic-analytics-funnel.sql", "0006-synthetic-privacy.sql", "0007-synthetic-expired-privacy.sql", "0008-synthetic-employees.sql", "0009-synthetic-menu-routing.sql", "0010-synthetic-rms-operators.sql", "0011-synthetic-feedback-privacy.sql"]) {
    run(["d1", "execute", "nonna-local", "--local", "--persist-to", persistPath, `--file=migrations/fixtures/${fixture}`]);
  }
  run(["r2", "object", "put", "nonna-media-local/__synthetic__/recovery-probe.txt", "--local", "--persist-to", persistPath, "--file", r2RecoveryFixture]);
}

const serverEnvironment = { ...process.env, NONNA_E2E: "true", NONNA_REQUIRE_LOCAL_MEDIA: "false" };
let serverCommand;
if (ownerSetup) {
  const build = spawnSync(process.execPath, [vite, "build"], { env: serverEnvironment, stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
  serverCommand = [wrangler, "dev", "--config", "dist/worker/wrangler.json", "--local", "--persist-to", persistPath,
    "--ip", "127.0.0.1", "--port", "5174"];
} else {
  serverCommand = [vite, "--host", "127.0.0.1", "--port", "5174", "--strictPort", "--bypass-lock"];
}
const server = spawn(process.execPath, serverCommand, {
  env: serverEnvironment,
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
