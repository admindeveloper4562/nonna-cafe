import { describe, expect, it } from "vitest";
import { readBoundedBytes, readBoundedJsonBody } from "../../src/modules/request-body";

describe("bounded JSON request bodies", () => {
  it("counts streamed bytes when Content-Length is absent", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"a":'));
          controller.enqueue(new TextEncoder().encode("1}"));
          controller.close();
        },
      }),
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    expect(request.headers.has("content-length")).toBe(false);
    await expect(readBoundedJsonBody(request, 16)).resolves.toEqual({ kind: "valid", value: { a: 1 } });

    const oversized = new Request("http://localhost/api", {
      method: "POST",
      body: new ReadableStream({ start: (controller) => { controller.enqueue(new Uint8Array(17)); controller.close(); } }),
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    expect(oversized.headers.has("content-length")).toBe(false);
    await expect(readBoundedJsonBody(oversized, 16)).resolves.toEqual({ kind: "too-large" });
  });

  it("returns bounded raw bytes for private file uploads", async () => {
    const request = new Request("http://localhost/api", {
      method: "PUT", body: new Uint8Array([1, 2, 3]),
    });
    await expect(readBoundedBytes(request, 3)).resolves.toEqual({ kind: "valid", bytes: new Uint8Array([1, 2, 3]) });

    const oversized = new Request("http://localhost/api", {
      method: "PUT", body: new Uint8Array([1, 2, 3, 4]),
    });
    await expect(readBoundedBytes(oversized, 3)).resolves.toEqual({ kind: "too-large" });
  });
});
