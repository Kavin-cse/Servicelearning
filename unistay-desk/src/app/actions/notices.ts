"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { checkOrigin, databaseError, type FormState } from "@/lib/actions";
import { uuid } from "@/lib/validation/forms";
function refresh() {
  for (const p of ["/notices", "/desk", "/"]) revalidatePath(p);
}
export async function saveNoticeAction(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  if (id && !uuid.safeParse(id).success) return { error: "Invalid notice." };
  const p = z
    .object({
      title: z.string().trim().min(1).max(150),
      body: z.string().trim().min(1).max(10000),
      pinned: z.boolean(),
      is_public: z.boolean(),
    })
    .safeParse({
      title: form.get("title"),
      body: form.get("body"),
      pinned: form.has("pinned"),
      is_public: form.has("is_public"),
    });
  if (!p.success)
    return { error: "Enter a title and notice text within the limits." };
  if (p.data.is_public && form.get("public_confirmed") !== "on")
    return {
      error:
        "Acknowledge the privacy warning before publishing a public notice.",
    };
  const result = id
    ? await client
        .from("notices")
        .update(p.data)
        .eq("id", id)
        .select("id")
        .single()
    : await client.from("notices").insert(p.data).select("id").single();
  if (result.error) return databaseError(result.error);
  refresh();
  return { success: "Notice saved." };
}
export async function deleteNoticeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success || form.get("confirmed") !== "on")
    return { error: "Confirm notice removal." };
  const { error } = await client
    .from("notices")
    .delete()
    .eq("id", id.data)
    .select("id")
    .single();
  if (error) return databaseError(error);
  refresh();
  return { success: "Notice removed." };
}
