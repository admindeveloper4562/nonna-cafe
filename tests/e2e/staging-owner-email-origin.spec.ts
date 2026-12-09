import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { stagingOwnerEmailRequest } from "../../src/client/staging-owner-email-api";

test("the private Preview document preserves Origin without leaking its page path", async ({ page }) => {
  // A real loopback HTTP server sees the browser's actual wire headers. Request
  // interception can observe headers before the browser's network stack adds them.
  let origin = "";
  const server = createServer((request, response) => {
    if (request.method === "GET" && request.url === "/admin/") {
      response.writeHead(200, { "Content-Type": "text/html", "Referrer-Policy": "no-referrer" });
      response.end("<!doctype html><title>Owner verification fixture</title>");
      return;
    }
    if (request.method === "POST" && request.url === "/owner-code") {
      const { origin: sentOrigin, referer } = request.headers;
      request.resume();
      response.writeHead(sentOrigin === origin && (!referer || referer === `${origin}/`) ? 202 : 400);
      response.end();
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Loopback address missing");
    origin = `http://127.0.0.1:${address.port}`;
    await page.goto(`${origin}/admin/`);
    const status = await page.evaluate(async (options) => (await fetch("/owner-code", options)).status,
      stagingOwnerEmailRequest({}));
    expect(status).toBe(202);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
