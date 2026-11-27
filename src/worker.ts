import { Hono, type Context } from "hono";
import { ApiErrorSchema, HealthResponseSchema } from "../packages/contracts/src";
import { mediaKeys } from "./media/manifest";
import { R2MediaProvider } from "./media/provider";

type WorkerVariables = { requestId: string };
const app = new Hono<{ Bindings: Env; Variables: WorkerVariables }>();
const requestIdPattern = /^[A-Za-z0-9_-]{8,64}$/;

app.use("*", async (context, next) => {
  const supplied = context.req.header("x-request-id")?.trim();
  context.set("requestId", supplied && requestIdPattern.test(supplied) ? supplied : crypto.randomUUID());
  await next();
  context.header("X-Request-ID", context.get("requestId"));
});

app.get("/healthz", (context) => {
  context.header("Cache-Control", "no-store");
  return context.json(HealthResponseSchema.parse({ status: "ok" }));
});

// Compatibility route for the INIT-001 health contract.
app.get("/api/health", (context) => {
  context.header("Cache-Control", "no-store");
  return context.json({ status: "ok", service: "nonna-cafe" });
});

app.get("/media/*", async (context) => {
  if (context.env.MEDIA_PUBLISHING_ENABLED !== "true" || !context.env.MEDIA) {
    return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  }

  const key = context.req.path.slice("/media/".length);
  const response = await new R2MediaProvider(context.env.MEDIA, mediaKeys).get(key);
  if (!response) return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  return response;
});

app.notFound((context) => errorResponse(context, "NOT_FOUND", "The requested resource was not found.", 404));

app.onError((_error, context) => {
  console.error(JSON.stringify({ level: "error", code: "INTERNAL_ERROR", requestId: context.get("requestId") }));
  return errorResponse(context, "INTERNAL_ERROR", "An unexpected error occurred.", 500);
});

function errorResponse(
  context: Context<{ Bindings: Env; Variables: WorkerVariables }>,
  code: string,
  message: string,
  status: 404 | 500,
) {
  const payload = ApiErrorSchema.parse({ code, message, requestId: context.get("requestId") });
  return context.json(payload, status, { "Cache-Control": "no-store" });
}

export default app;
