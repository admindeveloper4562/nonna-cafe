import type { SupportedImageMime } from "../media/inspect-image";

const accepted = new Set<SupportedImageMime>(["image/jpeg", "image/png", "image/webp"]);

export type PreparedBrowserImage = {
  original: File;
  derivative: Blob;
  source: { mime: SupportedImageMime; bytes: number; sha256: string; width: number; height: number };
  derivativeInfo: { mime: SupportedImageMime; bytes: number; sha256: string; width: number; height: number };
};

export async function prepareBrowserImage(file: File): Promise<PreparedBrowserImage> {
  if (!accepted.has(file.type as SupportedImageMime)) throw new Error("Choose a JPEG, PNG or WebP photo.");
  if (file.size < 1 || file.size > 10 * 1024 * 1024) throw new Error("Photo uploads must be 10 MB or smaller.");
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40_000_000) throw new Error("The photo exceeds 40 megapixels.");
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This browser cannot prepare a responsive photo.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const derivative = await canvasBlob(canvas, "image/webp");
    if (!accepted.has(derivative.type as SupportedImageMime) || derivative.size > 3 * 1024 * 1024) {
      throw new Error("The browser could not prepare a supported photo derivative under 3 MB.");
    }
    return {
      original: file,
      derivative,
      source: { mime: file.type as SupportedImageMime, bytes: file.size, sha256: await sha256(file), width: bitmap.width, height: bitmap.height },
      derivativeInfo: { mime: derivative.type as SupportedImageMime, bytes: derivative.size, sha256: await sha256(derivative), width: canvas.width, height: canvas.height },
    };
  } finally { bitmap.close(); }
}

async function sha256(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function canvasBlob(canvas: HTMLCanvasElement, preferredType: string) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Photo processing failed. Try a different image.")), preferredType, 0.84));
}
