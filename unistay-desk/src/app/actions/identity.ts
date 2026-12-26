"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { checkOrigin, type FormState, databaseError } from "@/lib/actions";
import { uuid } from "@/lib/validation/forms";
import {
  decodeKey,
  encryptIdentity,
  decryptIdentity,
} from "@/lib/identity-crypto";
export type IdentityState = FormState & { revealed?: string };
export async function saveIdentityAction(
  _: IdentityState,
  form: FormData,
): Promise<IdentityState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({
      residentId: uuid,
      number: z
        .string()
        .trim()
        .min(5)
        .max(40)
        .regex(/^[A-Za-z0-9]+$/),
    })
    .safeParse(Object.fromEntries(form));
  if (!p.success)
    return {
      error: "Use a valid ID number containing letters and digits only.",
    };
  const { data: resident, error } = await client
    .from("residents")
    .select("id_type,id_last_four")
    .eq("id", p.data.residentId)
    .single();
  if (
    error ||
    resident.id_last_four.toUpperCase() !==
      p.data.number.slice(-4).toUpperCase()
  )
    return {
      error:
        "The full number must match this resident’s stored final four characters.",
    };
  let ciphertext;
  try {
    ciphertext = encryptIdentity(
      p.data.number,
      p.data.residentId,
      decodeKey(process.env.ID_ENCRYPTION_KEY ?? ""),
    );
  } catch {
    return { error: "The server encryption key is missing or invalid." };
  }
  const { error: e } = await client.rpc("save_resident_identity", {
    p_resident_id: p.data.residentId,
    p_expected_type: resident.id_type,
    p_expected_last_four: resident.id_last_four,
    p_ciphertext: ciphertext,
  });
  if (e) return databaseError(e);
  revalidatePath("/residents/" + p.data.residentId);
  return { success: "Optional full ID encrypted and saved." };
}
export async function revealIdentityAction(
  _: IdentityState,
  form: FormData,
): Promise<IdentityState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const id = uuid.safeParse(form.get("residentId"));
  if (!id.success) return { error: "Invalid resident." };
  const { data, error } = await client
    .from("resident_identity_secrets")
    .select("ciphertext,key_version")
    .eq("resident_id", id.data)
    .single();
  if (error) return { error: "No optional full ID is stored." };
  try {
    if (data.key_version !== 1) throw new Error("Unsupported key");
    return {
      revealed: decryptIdentity(
        data.ciphertext,
        id.data,
        decodeKey(process.env.ID_ENCRYPTION_KEY ?? ""),
      ),
    };
  } catch {
    return {
      error: "Unable to decrypt. Check the owner’s encryption-key backup.",
    };
  }
}
export async function removeIdentityAction(
  _: IdentityState,
  form: FormData,
): Promise<IdentityState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const id = uuid.safeParse(form.get("residentId"));
  if (!id.success) return { error: "Invalid resident." };
  const { error } = await client
    .from("resident_identity_secrets")
    .delete()
    .eq("resident_id", id.data);
  if (error) return databaseError(error);
  revalidatePath("/residents/" + id.data);
  return {
    success: "Optional full ID removed. The last four characters remain.",
  };
}
