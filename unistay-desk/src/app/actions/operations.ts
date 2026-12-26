"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { checkOrigin, databaseError, type FormState } from "@/lib/actions";
import {
  fields,
  residentSchema,
  uuid,
  roomSchema,
  tenancySchema,
  transferSchema,
  noticeSchema,
  checkoutSchema,
  settingsSchema,
  wardenSchema,
} from "@/lib/validation/forms";
import { validateIdentityStorageKey } from "@/lib/identity-crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
function refreshOperations() {
  for (const path of ["/desk", "/residents", "/rooms", "/tenancies", "/vacate"])
    revalidatePath(path, "page");
}
export async function saveResidentAction(
  residentId: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = residentSchema.safeParse(fields(form));
  if (!p.success)
    return {
      error: "Check the resident details.",
      fieldErrors: z.flattenError(p.error).fieldErrors,
    };
  if (residentId && !uuid.safeParse(residentId).success)
    return { error: "Invalid resident." };
  const result = residentId
    ? await client
        .from("residents")
        .update(p.data)
        .eq("id", residentId)
        .select("id")
        .single()
    : await client.from("residents").insert(p.data).select("id").single();
  if (result.error) return databaseError(result.error);
  refreshOperations();
  revalidatePath("/residents/" + result.data.id);
  redirect("/residents/" + result.data.id + "?saved=1");
}
export async function configureBedsAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  let beds: unknown;
  try {
    beds = JSON.parse(String(form.get("beds")));
  } catch {
    return { error: "Invalid bed list." };
  }
  const p = roomSchema.safeParse({ roomId: form.get("roomId"), beds });
  if (!p.success) return { error: p.error.issues[0].message };
  const { error } = await client.rpc("configure_beds", {
    p_room_id: p.data.roomId,
    p_beds: p.data.beds,
  });
  if (error) return databaseError(error);
  refreshOperations();
  revalidatePath("/rooms/" + p.data.roomId);
  return { success: "Bed configuration saved." };
}
export async function startTenancyAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = tenancySchema.safeParse(fields(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { error } = await client.rpc("start_tenancy", {
    p_resident_id: p.data.resident_id,
    p_bed_id: p.data.bed_id,
    p_move_in: p.data.move_in_date,
    p_override: p.data.rent_override,
  });
  if (error) return databaseError(error);
  refreshOperations();
  revalidatePath("/residents/" + p.data.resident_id);
  return { success: "Bed allocated. The tenancy is active." };
}
export async function transferBedAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = transferSchema.safeParse(fields(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { error } = await client.rpc("transfer_bed", {
    p_tenancy_id: p.data.tenancy_id,
    p_bed_id: p.data.bed_id,
    p_date: p.data.date,
  });
  if (error) return databaseError(error);
  refreshOperations();
  revalidatePath("/residents", "layout");
  return { success: "Bed transfer completed." };
}
export async function recordNoticeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = noticeSchema.safeParse(fields(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { error } = await client.rpc("record_vacate_notice", {
    p_tenancy_id: p.data.tenancy_id,
    p_intended_date: p.data.intended_date,
  });
  if (error) return databaseError(error);
  refreshOperations();
  revalidatePath("/residents", "layout");
  return {
    success: "Notice recorded. The bed remains occupied until checkout.",
  };
}
export async function cancelNoticeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const id = uuid.safeParse(form.get("tenancy_id"));
  if (!id.success) return { error: "Invalid tenancy." };
  const { error } = await client.rpc("cancel_vacate_notice", {
    p_tenancy_id: id.data,
  });
  if (error) return databaseError(error);
  refreshOperations();
  revalidatePath("/residents", "layout");
  return { success: "Notice cancelled." };
}
export async function checkoutAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = checkoutSchema.safeParse(fields(form));
  if (!p.success || form.get("confirmed") !== "on")
    return {
      error:
        "Confirm that the resident has physically moved out and enter a valid date.",
    };
  const { error } = await client.rpc("complete_move_out", {
    p_tenancy_id: p.data.tenancy_id,
    p_date: p.data.date,
  });
  if (error) return databaseError(error);
  refreshOperations();
  revalidatePath("/residents", "layout");
  return {
    success:
      "Checkout completed. The bed is now vacant; deposit settlement is separate.",
  };
}
export async function saveSettingsAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = settingsSchema.safeParse({
    ...fields(form),
    prorate_mid_month: form.has("prorate_mid_month"),
    enforce_admin_mfa: form.has("enforce_admin_mfa"),
    store_full_id_numbers: form.has("store_full_id_numbers"),
    show_room_availability: form.has("show_room_availability"),
  });
  if (!p.success) return { error: p.error.issues[0].message };
  try {
    validateIdentityStorageKey(
      p.data.store_full_id_numbers,
      process.env.ID_ENCRYPTION_KEY ?? "",
    );
  } catch {
    return {
      error:
        "Full-ID storage requires a server-only ID_ENCRYPTION_KEY containing exactly 32 random bytes in canonical base64.",
    };
  }
  const { error } = await client
    .from("settings")
    .update(p.data)
    .eq("id", true)
    .select("id")
    .single();
  if (error) return databaseError(error);
  revalidatePath("/settings");
  revalidatePath("/");
  return { success: "Settings saved. Issued dues remain unchanged." };
}
export async function saveRateAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({
      sharing_type: z.coerce.number().int().min(1).max(12),
      monthly_amount: z.coerce
        .number()
        .positive()
        .max(999999.99)
        .multipleOf(0.01),
    })
    .safeParse(fields(form));
  if (!p.success)
    return {
      error:
        "Enter a sharing type from 1–12 and a positive rent with up to two decimals.",
    };
  const { error } = await client.from("rent_rates").upsert(p.data);
  if (error) return databaseError(error);
  revalidatePath("/settings");
  revalidatePath("/rooms");
  return { success: "Room rate saved." };
}
export async function createWardenAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = wardenSchema.safeParse(fields(form));
  if (!p.success) return { error: p.error.issues[0].message };
  let admin;
  try {
    admin = supabaseAdmin();
  } catch {
    return {
      error:
        "Set the server-only service-role key to provision staff accounts.",
    };
  }
  const { data, error } = await admin.auth.admin.createUser({
    email: p.data.email,
    password: p.data.password,
    email_confirm: true,
  });
  if (error)
    return {
      error:
        "Account creation failed. Check the email, password policy and whether that user already exists.",
    };
  const { error: profileError } = await client.rpc("register_warden", {
    p_user_id: data.user.id,
    p_name: p.data.name,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return {
      error: "Staff profile creation failed. No staff access was granted.",
    };
  }
  revalidatePath("/staff");
  return {
    success:
      "Warden created. Share the credentials privately and ask them to change the initial password.",
  };
}
export async function toggleWardenAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({ id: uuid, enabled: z.enum(["true", "false"]) })
    .safeParse(fields(form));
  if (!p.success) return { error: "Invalid staff account." };
  const enabled = p.data.enabled === "true";
  const { error } = await client.rpc("set_warden_enabled", {
    p_user_id: p.data.id,
    p_enabled: enabled,
  });
  if (error) return databaseError(error);
  // Database access is denied immediately. Auth banning is additional defense.
  let authError = false;
  try {
    const { error: e } = await supabaseAdmin().auth.admin.updateUserById(
      p.data.id,
      { ban_duration: enabled ? "none" : "876000h" },
    );
    authError = !!e;
  } catch {
    authError = true;
  }
  revalidatePath("/staff");
  return authError
    ? {
        success: enabled
          ? "Database access enabled."
          : "Database access disabled immediately.",
        error:
          "Auth status could not be synchronized. Check the service-role key and update this user in Supabase Auth.",
      }
    : {
        success: enabled
          ? "Staff access enabled."
          : "Staff access disabled; database access is blocked and Auth sign-in is banned.",
      };
}
