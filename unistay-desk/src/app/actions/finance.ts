"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { checkOrigin, databaseError, type FormState } from "@/lib/actions";
import { uuid, pastDate, date } from "@/lib/validation/forms";
import {
  amount,
  paymentSchema,
  month,
  checklistSchema,
  checklistLabels,
  overrideSchema,
} from "@/lib/finance";
function refresh() {
  for (const p of ["/rent", "/desk", "/stays", "/rules", "/reports"])
    revalidatePath(p, "layout");
}
export async function generateDuesAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = month.safeParse(form.get("month"));
  if (!p.success) return { error: "Choose a valid billing month." };
  const { data, error } = await client.rpc("generate_dues", {
    p_month: p.data + "-01",
  });
  if (error) return databaseError(error);
  refresh();
  return { success: `${data} dues generated. Existing dues were preserved.` };
}
export async function recordPaymentAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = paymentSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const { data, error } = await client.rpc("record_payment", {
    p_due_id: p.data.due_id,
    p_amount: p.data.amount,
    p_payment_date: p.data.payment_date,
    p_mode: p.data.mode,
    p_request_id: p.data.request_id,
    p_upi_reference: p.data.upi_reference,
  });
  if (error) return databaseError(error);
  refresh();
  redirect("/payments/" + data.id);
}
export async function voidPaymentAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({ payment_id: uuid, reason: z.string().trim().min(3).max(500) })
    .safeParse(Object.fromEntries(form));
  if (!p.success)
    return { error: "Provide a payment and a reason of 3–500 characters." };
  const { error } = await client.rpc("void_payment", {
    p_payment_id: p.data.payment_id,
    p_reason: p.data.reason,
  });
  if (error) return databaseError(error);
  refresh();
  revalidatePath("/payments/" + p.data.payment_id);
  return { success: "Payment voided. Its receipt number remains reserved." };
}
export async function depositAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({
      tenancy_id: uuid,
      amount: z.coerce.number().min(0).max(999999.99).multipleOf(0.01),
      received_on: pastDate,
    })
    .safeParse(Object.fromEntries(form));
  if (!p.success)
    return { error: "Enter a valid tenancy, amount and received date." };
  const { error } = await client.rpc("record_deposit", {
    p_tenancy_id: p.data.tenancy_id,
    p_amount: p.data.amount,
    p_received_on: p.data.received_on,
  });
  if (error) return databaseError(error);
  refresh();
  return { success: "Deposit recorded." };
}
export async function deductionAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({
      deposit_id: uuid,
      amount,
      reason: z.string().trim().min(3).max(500),
    })
    .safeParse(Object.fromEntries(form));
  if (!p.success)
    return { error: "Enter a positive deduction and its reason." };
  const { error } = await client.rpc("add_deposit_deduction", {
    p_deposit_id: p.data.deposit_id,
    p_amount: p.data.amount,
    p_reason: p.data.reason,
  });
  if (error) return databaseError(error);
  refresh();
  return { success: "Deduction recorded." };
}
export async function removeDeductionAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = uuid.safeParse(form.get("deduction_id"));
  if (!p.success) return { error: "Invalid deduction." };
  const { error } = await client.rpc("remove_deposit_deduction", {
    p_deduction_id: p.data,
  });
  if (error) return databaseError(error);
  refresh();
  return { success: "Deduction removed." };
}
export async function settleDepositAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({ deposit_id: uuid, settled_on: pastDate })
    .safeParse(Object.fromEntries(form));
  if (!p.success || form.get("confirmed") !== "on")
    return {
      error: "Confirm the refund was paid and select the settlement date.",
    };
  const { error } = await client.rpc("settle_deposit", {
    p_deposit_id: p.data.deposit_id,
    p_settled_on: p.data.settled_on,
  });
  if (error) return databaseError(error);
  refresh();
  return { success: "Deposit settled. Deductions are now frozen." };
}
export async function overrideAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = overrideSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Enter a valid rent and effective date." };
  const { error } = await client.rpc("set_tenancy_override", {
    p_tenancy_id: p.data.tenancy_id,
    p_amount: p.data.amount,
    p_effective: p.data.effective,
  });
  if (error) return databaseError(error);
  refresh();
  revalidatePath("/residents", "layout");
  return {
    success: "Override scheduled. Previously issued dues are unchanged.",
  };
}
export async function checklistAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = checklistSchema.safeParse({
    tenancy_id: form.get("tenancy_id"),
    kind: form.get("kind"),
    notes: form.get("notes"),
    complete: form.has("complete"),
    items: checklistLabels.map((item, i) => ({
      item,
      condition: form.get("condition_" + i),
      notes: form.get("notes_" + i),
    })),
  });
  if (!p.success)
    return {
      error:
        "Complete every condition item and keep notes within the displayed limits.",
    };
  const { error } = await client.rpc("save_checklist", {
    p_tenancy_id: p.data.tenancy_id,
    p_kind: p.data.kind,
    p_notes: p.data.notes,
    p_items: p.data.items,
    p_complete: p.data.complete,
  });
  if (error) return databaseError(error);
  refresh();
  return { success: "Checklist saved." };
}
export async function publishRulesAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({
      version: z.string().trim().min(1).max(30),
      content: z.string().trim().min(1).max(30000),
      effective_on: date,
    })
    .safeParse(Object.fromEntries(form));
  if (!p.success)
    return { error: "Provide a version, rules text and effective date." };
  const { error } = await client.from("rules_versions").insert(p.data);
  if (error) return databaseError(error);
  refresh();
  return {
    success: "Rules version published. Published versions cannot be edited.",
  };
}
export async function acceptRulesAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  await checkOrigin();
  const { client } = await requireStaff();
  const p = z
    .object({ tenancy_id: uuid, rules_version_id: uuid, accepted_on: pastDate })
    .safeParse(Object.fromEntries(form));
  if (!p.success || form.get("confirmed") !== "on")
    return {
      error: "Confirm the resident accepted these rules and select the date.",
    };
  const { error } = await client.from("rules_acceptances").insert(p.data);
  if (error) return databaseError(error);
  refresh();
  return { success: "Rules acceptance recorded on the resident’s behalf." };
}
