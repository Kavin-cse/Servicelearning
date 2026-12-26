import { z } from "zod";

export const demoEmails = [
  "demo-admin@unistay.invalid",
  "demo-warden@unistay.invalid",
];
export function assertLocalDemo(url, confirmation) {
  if (confirmation !== "local")
    throw new Error(
      "Refusing demo operation: set DEMO_CONFIRM=local explicitly.",
    );
  // Reject alternate IP notations and URL userinfo before URL normalisation.
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/?$/.test(url ?? "")) {
    throw new Error(
      "Demo requires an exact http://localhost or http://127.0.0.1 origin, without a path or credentials.",
    );
  }
  const parsed = new URL(url);
  if (parsed.username || parsed.password || parsed.search || parsed.hash)
    throw new Error("Unsafe demo URL.");
  return parsed.origin;
}
export function demoPort(value = "54322") {
  return z.coerce.number().int().min(1024).max(65535).parse(value);
}
export function demoUserId(value) {
  return z.uuid().parse(value);
}
export function residentId(index) {
  return `d3000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}
