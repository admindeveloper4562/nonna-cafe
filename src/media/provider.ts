export interface MediaProvider {
  get(key: string): Promise<Response | null>;
}

export class R2MediaProvider implements MediaProvider {
  constructor(
    private readonly bucket: Pick<R2Bucket, "get">,
    private readonly allowedKeys: ReadonlySet<string>,
  ) {}

  async get(key: string): Promise<Response | null> {
    if (!this.allowedKeys.has(key)) return null;
    const object = await this.bucket.get(key);
    if (!object) return null;

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Cache-Control", "public, max-age=3600");
    headers.set("ETag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  }
}
