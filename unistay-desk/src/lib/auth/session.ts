import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
export const getIdentity = cache(async () => {
  if (!isConfigured()) redirect("/setup");
  const client = await supabaseServer();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) redirect("/login");
  const { data, error: accessError } = await client.rpc("staff_access_context");
  if (accessError)
    throw new Error(
      "Unable to check staff access. Check the database migrations.",
    );
  const profile = data?.[0];
  if (!profile?.enabled) redirect("/login?reason=access");
  return { client, user, profile };
});
export const requireStaff = cache(async () => {
  const identity = await getIdentity();
  if (identity.profile.requires_mfa && identity.profile.aal !== "aal2")
    redirect("/mfa");
  return identity;
});
/**
 * Compatible alias retained for existing imports. Owner (`admin`) and Warden
 * (`warden`) share full functional parity; MFA AAL2 applies to both roles when
 * enrolled or globally enforced.
 */
export async function requireAdmin() {
  return requireStaff();
}
