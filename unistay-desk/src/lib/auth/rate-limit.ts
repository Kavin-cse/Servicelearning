import { createHash } from "node:crypto";
const attempts = new Map<string, { count: number; expires: number }>();
const windowMs = 10 * 60 * 1000;
// Best-effort per-process limiter; Supabase Auth's limits remain the durable layer.
export function allowLogin(
  email: string,
  ip: string,
  now = Date.now(),
): boolean {
  const key = createHash("sha256")
    .update(email.toLowerCase() + "|" + ip)
    .digest("hex");
  for (const [k, v] of attempts) if (v.expires <= now) attempts.delete(k);
  const entry = attempts.get(key);
  if (entry) {
    entry.count++;
    return entry.count <= 10;
  }
  if (attempts.size >= 5000) return false;
  attempts.set(key, { count: 1, expires: now + windowMs });
  return true;
}
