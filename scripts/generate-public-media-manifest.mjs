import { readFileSync, writeFileSync } from "node:fs";

const sourcePath = new URL("../src/media/manifest.json", import.meta.url);
const outputPath = new URL("../src/media/public-manifest.json", import.meta.url);
const manifest = JSON.parse(readFileSync(sourcePath, "utf8"));
const projection = {
  assets: manifest.assets.map(({ id, alt, focalPoint, derivatives }) => ({
    id,
    alt,
    focalPoint,
    derivatives: derivatives.map(({ variant, key, width, height }) => ({ variant, key, width, height })),
  })),
};
const expected = `${JSON.stringify(projection, null, 2)}\n`;

if (process.argv.includes("--check")) {
  if (readFileSync(outputPath, "utf8") !== expected) {
    throw new Error("Public media manifest is stale; run npm run media:manifest.");
  }
  console.log(`Public media manifest verified: ${projection.assets.length} assets.`);
} else {
  writeFileSync(outputPath, expected);
  console.log(`Generated public media manifest: ${projection.assets.length} assets.`);
}
