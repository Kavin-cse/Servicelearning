import { z } from "zod";
const due = z.object({
  id: z.string(),
  tenancy_id: z.string(),
  resident: z.string(),
  period_start: z.string(),
  period_end: z.string(),
  due_date: z.string(),
  amount: z.number(),
  paid_amount: z.number(),
  pending_amount: z.number(),
  status: z.string(),
});
const payment = z.object({
  id: z.string(),
  receipt_number: z.string(),
  due_id: z.string(),
  resident: z.string(),
  amount: z.number(),
  payment_date: z.string(),
  mode: z.string(),
  upi_reference: z.string().nullable(),
  void_reason: z.string().nullable(),
  voided_at: z.string().nullable(),
});
export const reportSchema = z.object({
  month: z.string(),
  as_of: z.string(),
  pg_name: z.string(),
  collected: z.number(),
  billed: z.number(),
  pending: z.number(),
  beds: z.number(),
  occupied: z.number(),
  vacant: z.number(),
  occupancy: z.number(),
  dues: z.array(due),
  payments: z.array(payment),
  trend: z.array(z.object({ month: z.string(), collected: z.number() })),
});
export type OwnerReport = z.infer<typeof reportSchema>;
export function excelText(value: string): string {
  return /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
}
