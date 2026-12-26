import { z } from "zod";
import { uuid, pastDate, date } from "@/lib/validation/forms";
export const amount = z.coerce
  .number()
  .positive()
  .max(999999.99)
  .multipleOf(0.01);
export const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((v) => v >= "2000-01" && v <= "2100-12");
export function monthBounds(value: string) {
  const start = value + "-01";
  const d = new Date(start + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return { start, end: d.toISOString().slice(0, 10) };
}
export const paymentSchema = z
  .object({
    due_id: uuid,
    amount,
    payment_date: pastDate,
    mode: z.enum(["UPI", "cash"]),
    request_id: uuid,
    upi_reference: z
      .string()
      .trim()
      .max(150)
      .transform((v) => v || null),
  })
  .refine(
    (v) => v.mode !== "cash" || v.upi_reference === null,
    "Cash payments cannot have a UPI reference.",
  );
export const checklistLabels = [
  "Room walls and floor",
  "Bed and mattress",
  "Cupboard and lock",
  "Keys and fittings",
] as const;
export const checklistSchema = z.object({
  tenancy_id: uuid,
  kind: z.enum(["move_in", "move_out"]),
  notes: z.string().max(4000),
  complete: z.boolean(),
  items: z
    .array(
      z.object({
        item: z.enum(checklistLabels),
        condition: z.enum(["good", "damaged", "missing", "not_applicable"]),
        notes: z.string().max(1000),
      }),
    )
    .length(4),
});
export const overrideSchema = z.object({
  tenancy_id: uuid,
  amount,
  effective: date,
});
