import { z } from "zod";
import { todayIST } from "@/lib/format";
export const uuid = z.uuid();
export const date = z.iso.date();
export const pastDate = date.refine(
  (value) => value <= todayIST(),
  "Choose today or an earlier date.",
);
export const password = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128)
  .regex(/[a-z]/, "Add a lowercase letter.")
  .regex(/[A-Z]/, "Add an uppercase letter.")
  .regex(/[0-9]/, "Add a number.")
  .regex(/[^A-Za-z0-9]/, "Add a symbol.");
export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{10,15}$/, "Use 10–15 digits, optionally starting with +.");
export const residentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone,
  guardian_name: z.string().trim().min(1).max(120),
  guardian_phone: phone,
  college_or_workplace: z
    .string()
    .trim()
    .max(200)
    .transform((v) => v || null),
  id_type: z.enum([
    "aadhaar",
    "passport",
    "driving_licence",
    "voter_id",
    "other",
  ]),
  id_last_four: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{4}$/, "Enter only the final four characters."),
});
export const bedSchema = z.object({
  label: z.string().trim().min(1).max(20),
  cupboard_number: z.string().trim().min(1).max(30),
});
export const roomSchema = z.object({
  roomId: z.coerce
    .number()
    .int()
    .refine(
      (v) =>
        Math.floor(v / 100) >= 1 &&
        Math.floor(v / 100) <= 6 &&
        v % 100 >= 1 &&
        v % 100 <= 8,
    ),
  beds: z
    .array(bedSchema)
    .min(1)
    .max(12)
    .refine(
      (v) => new Set(v.map((b) => b.label)).size === v.length,
      "Bed labels must be unique.",
    )
    .refine(
      (v) => new Set(v.map((b) => b.cupboard_number)).size === v.length,
      "Cupboard numbers must be unique.",
    ),
});
export const tenancySchema = z.object({
  resident_id: uuid,
  bed_id: uuid,
  move_in_date: pastDate,
  rent_override: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.coerce.number().positive().max(999999.99).multipleOf(0.01).optional(),
  ),
});
export const transferSchema = z.object({
  tenancy_id: uuid,
  bed_id: uuid,
  date: pastDate,
});
export const noticeSchema = z.object({
  tenancy_id: uuid,
  intended_date: date.refine(
    (v) => v >= todayIST(),
    "Choose today or a later date.",
  ),
});
export const checkoutSchema = z.object({ tenancy_id: uuid, date: pastDate });
export const wardenSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().trim().toLowerCase(),
  password,
});
export const settingsSchema = z.object({
  pg_name: z.string().trim().min(1).max(120),
  billing_cycle: z.enum(["calendar_month", "move_in_anniversary"]),
  due_day: z.coerce.number().int().min(1).max(28),
  prorate_mid_month: z.boolean(),
  transfer_rent_behavior: z.enum(["next_due_month", "transfer_date"]),
  enforce_admin_mfa: z.boolean(),
  store_full_id_numbers: z.boolean(),
  show_room_availability: z.boolean(),
});
export function fields(form: FormData) {
  return Object.fromEntries(form.entries());
}
