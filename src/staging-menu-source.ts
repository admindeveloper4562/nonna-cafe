import { StagingMenuSourceSchema } from "./shared/staging-menu-source";

// Accessed only by the authenticated staging Preview Worker. The exact reconciled
// file stays in isolated staging R2, not the publicly readable source repository.
export const stagingMenuObjectKey = "staging-preview-menu-source.json";
const expectedSourceSha256 = "0ad8d0245f3b2ddced917190c0eb3922da4eca2293ee35a3e3cad7fd1f5af5da";
const expectedCatalogSha256 = "a8ac7075c03b72a85868c52c791b5b93dacb9e0582e1832466490bb5cb59e5e4";
const expectedSize = 65503;
const notReady = () => Response.json({ status: "unavailable" }, { status: 503 });

export async function stagingMenuSourceResponse(bucket: Pick<R2Bucket, "get">): Promise<Response> {
  const object = await bucket.get(stagingMenuObjectKey);
  if (!object || object.size !== expectedSize) return notReady();
  const bytes = await object.arrayBuffer();
  if (bytes.byteLength !== expectedSize) return notReady();
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  if (digest !== expectedCatalogSha256) return notReady();
  try {
    const parsed = StagingMenuSourceSchema.safeParse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
    if (!parsed.success || parsed.data.sourceSha256 !== expectedSourceSha256
      || parsed.data.categories.length !== 16 || parsed.data.items.length !== 220
      || parsed.data.items.reduce((count, item) => count + item.variants.length, 0) !== 60) return notReady();
    return Response.json(parsed.data, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return notReady();
  }
}
