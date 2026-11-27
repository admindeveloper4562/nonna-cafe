import rawManifest from "./manifest.json";
import { MediaManifestSchema } from "../../packages/contracts/src";

export const mediaManifest = MediaManifestSchema.parse(rawManifest);
export const mediaKeys = new Set(
  mediaManifest.assets.flatMap((asset) => asset.derivatives.map((derivative) => derivative.key)),
);

export function mediaUrl(key: string): string {
  return `/media/${key}`;
}
