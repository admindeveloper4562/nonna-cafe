export type BoundedJsonResult =
  | { kind: "valid"; value: unknown }
  | { kind: "invalid" }
  | { kind: "too-large" };

export type BoundedBytesResult =
  | { kind: "valid"; bytes: Uint8Array }
  | { kind: "invalid" }
  | { kind: "too-large" };

export async function readBoundedBytes(request: Request, maxBytes: number): Promise<BoundedBytesResult> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return { kind: "too-large" };
  const reader = request.body?.getReader();
  if (!reader) return { kind: "invalid" };

  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { kind: "too-large" };
      }
      chunks.push(value);
    }
  } catch {
    return { kind: "invalid" };
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { kind: "valid", bytes };
}

export async function readBoundedJsonBody(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const result = await readBoundedBytes(request, maxBytes);
  if (result.kind !== "valid") return result;
  try {
    return { kind: "valid", value: JSON.parse(new TextDecoder().decode(result.bytes)) as unknown };
  } catch {
    return { kind: "invalid" };
  }
}
