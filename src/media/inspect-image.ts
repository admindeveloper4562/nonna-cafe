export type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";
export type ImageInfo = { mime: SupportedImageMime; width: number; height: number };

const maximumPixels = 40_000_000;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

export async function inspectImage(bytes: Uint8Array, claimedMime: string): Promise<ImageInfo | null> {
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) return null;
  const mime = sniffMime(bytes);
  if (!mime || mime !== claimedMime) return null;
  const dimensions = mime === "image/png" ? await pngDimensions(bytes)
    : mime === "image/jpeg" ? jpegDimensions(bytes)
      : webpDimensions(bytes);
  if (!dimensions || dimensions.width < 1 || dimensions.height < 1 || dimensions.width * dimensions.height > maximumPixels) return null;
  return { mime, ...dimensions };
}

function sniffMime(bytes: Uint8Array): SupportedImageMime | null {
  if (pngSignature.every((byte, index) => bytes[index] === byte)) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  return null;
}

async function pngDimensions(bytes: Uint8Array) {
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let sawIdat = false;
  let idatEnded = false;
  let ended = false;
  const compressed: Uint8Array[] = [];
  while (offset + 12 <= bytes.length) {
    const length = readU32BE(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const crcOffset = dataStart + length;
    if (length > bytes.length || crcOffset + 4 > bytes.length || crc32(bytes, offset + 4, crcOffset) !== readU32BE(bytes, crcOffset)) return null;
    if (offset === 8) {
      if (type !== "IHDR" || length !== 13) return null;
      width = readU32BE(bytes, dataStart);
      height = readU32BE(bytes, dataStart + 4);
      bitDepth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
      if (bytes[dataStart + 10] !== 0 || bytes[dataStart + 11] !== 0 || bytes[dataStart + 12] !== 0) return null;
      if (!validPngDepth(colorType, bitDepth)) return null;
    } else if (type === "IDAT") {
      if (idatEnded) return null;
      sawIdat = true;
      compressed.push(bytes.slice(dataStart, crcOffset));
    } else {
      if (sawIdat) idatEnded = true;
      if (type === "IEND") {
        if (length !== 0 || !sawIdat || crcOffset + 4 !== bytes.length) return null;
        ended = true;
        break;
      }
      if (type === "acTL" || type === "fcTL" || type === "fdAT") return null;
      if (!["IHDR", "PLTE"].includes(type) && type[0] === type[0]?.toUpperCase()) return null;
    }
    offset = crcOffset + 4;
  }
  if (!ended || !width || !height || width * height > maximumPixels) return null;
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : 4;
  const expectedBytes = height * (1 + Math.ceil(width * channels * bitDepth / 8));
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes > maximumPixels * 5) return null;
  try {
    const parts = new Blob(compressed.map((part) => part.slice().buffer as ArrayBuffer)).stream().pipeThrough(new DecompressionStream("deflate"));
    const reader = parts.getReader();
    let decodedBytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      decodedBytes += value.length;
      if (decodedBytes > expectedBytes) { await reader.cancel(); return null; }
    }
    if (decodedBytes !== expectedBytes) return null;
  } catch { return null; }
  return { width, height };
}

function jpegDimensions(bytes: Uint8Array) {
  let offset = 2;
  let width = 0;
  let height = 0;
  let sawScan = false;
  let sawEnd = false;
  while (offset + 4 <= bytes.length) {
    while (offset < bytes.length && bytes[offset] !== 0xff) offset++;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9) { sawEnd = true; break; }
    if (marker === 0xda) { sawScan = true; break; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = readU16BE(bytes, offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 8) return null;
      height = readU16BE(bytes, offset + 3);
      width = readU16BE(bytes, offset + 5);
    }
    offset += length;
  }
  if (!sawScan || !width || !height) return null;
  for (let index = bytes.length - 2; index >= 0; index--) {
    if (bytes[index] === 0xff && bytes[index + 1] === 0xd9) { sawEnd = true; break; }
  }
  return sawEnd ? { width, height } : null;
}

function webpDimensions(bytes: Uint8Array) {
  if (readU32LE(bytes, 4) + 8 !== bytes.length) return null;
  let offset = 12;
  let dimensions: { width: number; height: number } | null = null;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, 4);
    const length = readU32LE(bytes, offset + 4);
    const start = offset + 8;
    if (start + length > bytes.length) return null;
    if (type === "VP8X" && length >= 10) {
      dimensions = { width: readU24LE(bytes, start + 4) + 1, height: readU24LE(bytes, start + 7) + 1 };
    } else if (type === "VP8 " && length >= 10 && bytes[start + 3] === 0x9d && bytes[start + 4] === 0x01 && bytes[start + 5] === 0x2a) {
      dimensions = { width: readU16LE(bytes, start + 6) & 0x3fff, height: readU16LE(bytes, start + 8) & 0x3fff };
    } else if (type === "VP8L" && length >= 5 && bytes[start] === 0x2f) {
      dimensions = { width: 1 + bytes[start + 1] + ((bytes[start + 2] & 0x3f) << 8), height: 1 + (bytes[start + 2] >> 6) + (bytes[start + 3] << 2) + ((bytes[start + 4] & 0x0f) << 10) };
    }
    offset = start + length + (length & 1);
  }
  return offset === bytes.length ? dimensions : null;
}

function validPngDepth(color: number, depth: number) {
  return color === 0 ? [1, 2, 4, 8, 16].includes(depth)
    : color === 2 ? [8, 16].includes(depth)
      : color === 3 ? [1, 2, 4, 8].includes(depth)
        : color === 4 || color === 6 ? [8, 16].includes(depth) : false;
}

function crc32(bytes: Uint8Array, start: number, end: number) {
  let crc = 0xffffffff;
  for (let index = start; index < end; index++) {
    crc ^= bytes[index]!;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}
function readU16BE(bytes: Uint8Array, offset: number) { return (bytes[offset]! << 8) | bytes[offset + 1]!; }
function readU32BE(bytes: Uint8Array, offset: number) { return ((bytes[offset]! * 0x1000000) + (bytes[offset + 1]! << 16) + (bytes[offset + 2]! << 8) + bytes[offset + 3]!) >>> 0; }
function readU16LE(bytes: Uint8Array, offset: number) { return bytes[offset]! | (bytes[offset + 1]! << 8); }
function readU24LE(bytes: Uint8Array, offset: number) { return bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16); }
function readU32LE(bytes: Uint8Array, offset: number) { return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0; }
