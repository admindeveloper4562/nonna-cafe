import { mediaKeys } from "../../src/media/manifest";

export const syntheticMediaKey = mediaKeys.values().next().value as string;
const syntheticBytes = new TextEncoder().encode("synthetic-media-fixture");

export function syntheticR2Bucket() {
  const reads: string[] = [];
  const bucket = {
    reads,
    async get(key: string) {
      reads.push(key);
      if (key !== syntheticMediaKey) return null;
      return {
        body: new Response(syntheticBytes).body,
        httpEtag: '"synthetic-etag"',
        writeHttpMetadata(headers: Headers) {
          headers.set("Content-Type", "image/webp");
        },
      };
    },
  };
  return bucket;
}
