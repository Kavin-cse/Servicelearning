import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export function decodeKey(encoded: string): Buffer {
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded)
    throw new Error("ID encryption key must be 32 bytes encoded as base64.");
  return key;
}
export function encryptIdentity(
  value: string,
  residentId: string,
  key: Buffer,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(residentId));
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(".");
}
export function decryptIdentity(
  payload: string,
  residentId: string,
  key: Buffer,
): string {
  const [version, iv, tag, encrypted, ...extra] = payload.split(".");
  if (version !== "v1" || !iv || !tag || !encrypted || extra.length)
    throw new Error("Invalid encrypted identity.");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64"),
  );
  cipher.setAAD(Buffer.from(residentId));
  cipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    cipher.update(Buffer.from(encrypted, "base64")),
    cipher.final(),
  ]).toString("utf8");
}

export function validateIdentityStorageKey(
  enabled: boolean,
  encoded: string,
): void {
  if (enabled) decodeKey(encoded);
}
