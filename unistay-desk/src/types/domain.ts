export type StaffRole = "admin" | "warden";
export type ResidentStatus = "active" | "on_notice" | "moved_out";
export type BedStatus = "occupied" | "vacant" | "notice_period";
export type DueStatus = "pending" | "partial" | "paid" | "overdue";
export type PaymentMode = "UPI" | "cash";
export type BillingCycle = "calendar_month" | "move_in_anniversary";
export type TransferRentBehavior = "next_due_month" | "transfer_date";
export type ChecklistKind = "move_in" | "move_out";
export type ChecklistCondition =
  "good" | "damaged" | "missing" | "not_applicable";
export type AllowedImageType = "image/jpeg" | "image/png" | "image/webp";

export interface PublicVacancy {
  sharing_type: number;
  monthly_rent: number;
  vacant_beds: number;
}

export interface BillingSettings {
  billing_cycle: BillingCycle;
  due_day: number;
  prorate_mid_month: boolean;
  transfer_rent_behavior: TransferRentBehavior;
  timezone: "Asia/Kolkata";
}

export const PUBLIC_NOTICE_WARNING =
  "Public notices are visible to everyone. Do not include resident names, phone numbers, ID details or payment information.";

export const UPLOAD_LIMIT_BYTES = 5 * 1024 * 1024;
export const SIGNED_URL_LIFETIME_SECONDS = 60;
