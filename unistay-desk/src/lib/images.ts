import sharp from "sharp";
import { UPLOAD_LIMIT_BYTES } from "@/types/domain";
export async function sanitizeImage(
  bytes: Buffer,
  mime: string,
): Promise<Buffer> {
  const formats: Record<string, string> = {
    "image/jpeg": "jpeg",
    "image/png": "png",
    "image/webp": "webp",
  };
  if (!formats[mime] || bytes.length === 0 || bytes.length > UPLOAD_LIMIT_BYTES)
    throw new Error("Use JPEG, PNG or WebP up to 5 MiB.");
  const image = sharp(bytes, {
    limitInputPixels: 20000000,
    failOn: "warning",
    animated: false,
  });
  const meta = await image.metadata();
  if (meta.format !== formats[mime] || (meta.pages ?? 1) > 1)
    throw new Error(
      "Image content does not match its type or contains multiple frames.",
    );
  const result = await image
    .rotate()
    .resize({
      width: 2000,
      height: 2000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 82 })
    .toBuffer();
  if (result.length > UPLOAD_LIMIT_BYTES)
    throw new Error("Processed image is too large.");
  return result;
}
export async function limitedBody(
  request: Request,
  max: number,
): Promise<Uint8Array> {
  if (Number(request.headers.get("content-length")) > max)
    throw new Error("Upload too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Upload missing.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > max) {
        await reader.cancel();
        throw new Error("Upload too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  return bytes;
}
