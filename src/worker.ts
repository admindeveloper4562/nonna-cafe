import { Hono } from "hono";

const app = new Hono();

app.get("/api/health", (context) => {
  context.header("Cache-Control", "no-store");
  return context.json({ status: "ok", service: "nonna-cafe" });
});

app.notFound((context) => context.json({ error: { code: "NOT_FOUND" } }, 404));

export default app;
