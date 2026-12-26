"use server";
import { z } from "zod";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getIdentity, requireStaff } from "@/lib/auth/session";
import { checkOrigin, type FormState } from "@/lib/actions";
import { allowLogin } from "@/lib/auth/rate-limit";
import { uuid, password } from "@/lib/validation/forms";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

export async function loginAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const parsed = z
    .object({
      email: z.email().trim().toLowerCase(),
      password: z.string().min(1).max(128),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a valid email and password." };
  const h = await headers();
  const ip = process.env.VERCEL
    ? (h.get("x-vercel-forwarded-for") ?? "unknown")
    : "local";
  if (!allowLogin(parsed.data.email, ip))
    return { error: "Too many sign-in attempts. Try again in 10 minutes." };
  const client = await supabaseServer();
  const { error } = await client.auth.signInWithPassword(parsed.data);
  if (error)
    return {
      error:
        "Sign-in unsuccessful. Check your credentials or try again shortly.",
    };
  const { data, error: contextError } = await client.rpc(
    "staff_access_context",
  );
  const p = data?.[0];
  if (contextError || !p?.enabled) {
    await client.auth.signOut({ scope: "local" });
    return {
      error:
        "This account does not have active staff access. Contact the owner.",
    };
  }
  revalidatePath("/", "layout");
  redirect(p.requires_mfa && p.aal !== "aal2" ? "/mfa" : "/desk");
}
export async function logoutAction() {
  await checkOrigin();
  const client = await supabaseServer();
  await client.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/login");
}
export type MfaState = FormState & {
  factorId?: string;
  qrCode?: string;
  secret?: string;
};
export async function enrollMfaAction(_: MfaState): Promise<MfaState> {
  await checkOrigin();
  const { client, profile } = await getIdentity();
  const { data: factors, error: listError } =
    await client.auth.mfa.listFactors();
  if (listError) return { error: "Unable to read authenticator settings." };
  if (factors.totp.length > 0)
    return {
      error: "An authenticator is already enrolled. Verify its code first.",
    };
  for (const factor of factors.all.filter(
    (f) => f.status === "unverified" && f.factor_type === "totp",
  )) {
    await client.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    friendlyName:
      profile.role === "admin" ? "UniStay Desk owner" : "UniStay Desk warden",
  });
  if (error)
    return {
      error: "Unable to start setup. Check that TOTP is enabled in Supabase.",
    };
  return {
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}
export async function verifyMfaAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await getIdentity();
  const p = z
    .object({ factorId: uuid, code: z.string().regex(/^\d{6}$/) })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Enter the six-digit authenticator code." };
  const { error } = await client.auth.mfa.challengeAndVerify(p.data);
  if (error)
    return {
      error:
        "Code verification failed. Check your authenticator and try again.",
    };
  revalidatePath("/", "layout");
  redirect("/desk");
}
export async function removeMfaAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client, profile } = await requireStaff();
  if (profile.aal !== "aal2")
    return { error: "Verify your authenticator before removing it." };
  const { data: settings, error } = await client
    .from("settings")
    .select("enforce_admin_mfa")
    .single();
  if (error || settings.enforce_admin_mfa)
    return {
      error:
        "Turn off staff MFA enforcement in Settings before removing the authenticator.",
    };
  const id = uuid.safeParse(form.get("factorId"));
  if (!id.success) return { error: "Invalid authenticator." };
  const { error: removeError } = await client.auth.mfa.unenroll({
    factorId: id.data,
  });
  if (removeError) return { error: "Unable to remove the authenticator." };
  await client.auth.refreshSession();
  revalidatePath("/account");
  return { success: "Authenticator removed." };
}
export async function changePasswordAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client, user } = await requireStaff();
  const p = z
    .object({
      current: z.string().min(1).max(128),
      password,
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, "New passwords must match.")
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const env = publicEnv();
  // Validate the old password in an isolated client; do not downgrade the current AAL2 session.
  const verifier = createClient(env.url, env.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { error } = await verifier.auth.signInWithPassword({
    email: user.email!,
    password: p.data.current,
  });
  if (error) return { error: "Current password could not be verified." };
  await verifier.auth.signOut({ scope: "local" });
  const { error: updateError } = await client.auth.updateUser({
    password: p.data.password,
  });
  if (updateError)
    return { error: "Unable to change password. Sign in again and retry." };
  return { success: "Password updated." };
}
