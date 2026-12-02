import { expect, it } from "vitest";
import stagingWorker from "../../src/staging-smoke-worker";

it("keeps the staging worker health-only and does not touch application bindings on other routes", async () => {
  const accessed: string[] = [];
  const unavailableBindings = new Proxy({}, {
    get(_target, property) {
      accessed.push(String(property));
      throw new Error(`unexpected staging binding access: ${String(property)}`);
    },
  });
  const env = {
    DB: unavailableBindings,
    MEDIA: unavailableBindings,
    PRIVATE_MEDIA: unavailableBindings,
    BACKUPS: unavailableBindings,
  };

  for (const [method, path] of [
    ["GET", "/"],
    ["GET", "/admin/"],
    ["GET", "/staff/"],
    ["GET", "/api/health"],
    ["GET", "/api/v1/auth"],
    ["GET", "/api/v1/admin"],
    ["POST", "/healthz"],
  ] as const) {
    const response = await stagingWorker.fetch(new Request(`https://staging.example${path}`, { method }), env as never);
    expect(response.status, `${method} ${path}`).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }

  expect(accessed).toEqual([]);
});
