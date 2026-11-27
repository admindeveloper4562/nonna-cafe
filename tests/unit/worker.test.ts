import { describe, expect, it } from "vitest";
import worker from "../../src/worker";

describe("Worker foundation", () => {
  it("returns an uncached health response", async () => {
    const response = await worker.request("http://localhost/api/health");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "ok",
      service: "nonna-cafe",
    });
  });

  it("returns a stable JSON error for unknown routes", async () => {
    const response = await worker.request("http://localhost/api/unknown");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: { code: "NOT_FOUND" } });
  });
});
