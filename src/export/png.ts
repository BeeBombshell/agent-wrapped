// Keep the chunks needed to decode the pixels, including palette transparency.
const imageChunks = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);

export async function stripPngMetadata(png: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes.length < 8 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) {
    throw new Error("Invalid PNG signature");
  }

  const decoder = new TextDecoder();
  const parts: BlobPart[] = [bytes.subarray(0, 8)];
  // Each chunk includes a 4-byte length, a 4-byte type, and a 4-byte CRC.
  for (let offset = 8; offset + 12 <= bytes.length; ) {
    const length = view.getUint32(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) break;
    const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
    if (imageChunks.has(type)) parts.push(bytes.subarray(offset, end));
    if (type === "IEND" && length === 0) return new Blob(parts, { type: "image/png" });
    offset = end;
  }
  throw new Error("Incomplete PNG");
}
