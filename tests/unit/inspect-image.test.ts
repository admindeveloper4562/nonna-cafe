import { describe, expect, it } from "vitest";
import { deflateSync } from "node:zlib";
import { inspectImage } from "../../src/media/inspect-image";

const onePixelPng = png([0, 255, 0, 0, 255]);

describe("uploaded image inspection", () => {
  it("checks the PNG container, CRCs and decoded dimensions", async () => {
    await expect(inspectImage(onePixelPng, "image/png")).resolves.toEqual({ mime: "image/png", width: 1, height: 1 });
  });

  it("rejects declared format mismatches and corrupt chunks", async () => {
    await expect(inspectImage(onePixelPng, "image/jpeg")).resolves.toBeNull();
    const corrupted = onePixelPng.slice();
    corrupted[29] = corrupted[29]! ^ 0xff;
    await expect(inspectImage(corrupted, "image/png")).resolves.toBeNull();
  });
});

function png(pixel: number[]) {
  const chunk = (name: string, data: Uint8Array) => {
    const type = new TextEncoder().encode(name);
    const body = new Uint8Array(type.length + data.length); body.set(type); body.set(data, type.length);
    const result = new Uint8Array(12 + data.length); new DataView(result.buffer).setUint32(0, data.length); result.set(body, 4);
    new DataView(result.buffer).setUint32(8 + data.length, crc32(body)); return result;
  };
  const header = new Uint8Array(13); new DataView(header.buffer).setUint32(0, 1); new DataView(header.buffer).setUint32(4, 1); header.set([8, 6, 0, 0, 0], 8);
  return concat([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(Uint8Array.from(pixel))), chunk("IEND", new Uint8Array())]);
}

function concat(parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0)); let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
