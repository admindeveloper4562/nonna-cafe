interface StagingBindings {
  DB: D1Database;
  MEDIA: R2Bucket;
  PRIVATE_MEDIA: R2Bucket;
  BACKUPS: R2Bucket;
}

export default {
  async fetch(request: Request, env: StagingBindings): Promise<Response> {
    const headers = { "Cache-Control": "no-store" };
    if (request.method !== "GET" || new URL(request.url).pathname !== "/healthz") {
      return new Response(null, { status: 404, headers });
    }

    try {
      const [migration] = await Promise.all([
        env.DB.prepare("SELECT id FROM d1_migrations LIMIT 1").first(),
        env.MEDIA.list({ limit: 1 }),
        env.PRIVATE_MEDIA.list({ limit: 1 }),
        env.BACKUPS.list({ limit: 1 }),
      ]);
      if (migration) return Response.json({ status: "ok" }, { headers });
    } catch {
      // Keep storage errors and bindings out of the public response.
    }
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  },
};
