import "server-only";
import { headers } from "next/headers";
import { publicEnv } from "@/lib/env";
import { isSameOrigin } from "@/lib/security";
export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
};
export async function checkOrigin() {
  const h = await headers();
  if (!isSameOrigin(h.get("origin"), publicEnv().siteUrl))
    throw new Error("Invalid request origin. Refresh the page and try again.");
}
export function databaseError(error: {
  code?: string;
  message: string;
}): FormState {
  const known: Record<string, string> = {
    "23505":
      "That record already exists. Check for an existing tenancy, bed label or cupboard number.",
    "23P01": "That bed is occupied for the selected dates. Choose another bed.",
    "42501":
      "This action is not permitted for your account. Sign in again if your permissions changed.",
    "23503": "This record is linked to another record or no longer exists.",
  };
  // Only deliberate application errors are safe to expose; never echo SQL internals.
  if (
    ["22023", "23514"].includes(error.code ?? "") &&
    !error.message.includes("constraint") &&
    !error.message.includes("relation")
  )
    return { error: error.message };
  return {
    error:
      known[error.code ?? ""] ??
      "The change could not be saved. Refresh and try again.",
  };
}
