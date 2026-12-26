// Generated from the checked-in migrations by scripts/generate-types.mjs.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type Database = { public: {
Tables: {
"amenities": {
Row: {
"id": string;
"slug": string;
"name": string;
"description": string;
"quantity": number | null;
"floor": number | null;
"display_order": number;
};
Insert: {
"id"?: string;
"slug": string;
"name": string;
"description": string;
"quantity"?: number | null;
"floor"?: number | null;
"display_order"?: number;
};
Update: {
"id"?: string;
"slug"?: string;
"name"?: string;
"description"?: string;
"quantity"?: number | null;
"floor"?: number | null;
"display_order"?: number;
};
Relationships: [];
};
"bed_allocations": {
Row: {
"id": string;
"tenancy_id": string;
"bed_id": string;
"starts_on": string;
"ends_on": string | null;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"bed_id": string;
"starts_on": string;
"ends_on"?: string | null;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"bed_id"?: string;
"starts_on"?: string;
"ends_on"?: string | null;
};
Relationships: [];
};
"beds": {
Row: {
"id": string;
"room_id": number;
"label": string;
"cupboard_number": string;
"enabled": boolean;
};
Insert: {
"id"?: string;
"room_id": number;
"label": string;
"cupboard_number": string;
"enabled"?: boolean;
};
Update: {
"id"?: string;
"room_id"?: number;
"label"?: string;
"cupboard_number"?: string;
"enabled"?: boolean;
};
Relationships: [];
};
"checklist_items": {
Row: {
"id": string;
"checklist_id": string;
"item": string;
"condition": string;
"notes": string | null;
};
Insert: {
"id"?: string;
"checklist_id": string;
"item": string;
"condition": string;
"notes"?: string | null;
};
Update: {
"id"?: string;
"checklist_id"?: string;
"item"?: string;
"condition"?: string;
"notes"?: string | null;
};
Relationships: [];
};
"checklist_photos": {
Row: {
"id": string;
"checklist_id": string;
"storage_path": string;
"mime_type": string;
"byte_size": number;
"uploaded_by": string;
"created_at": string;
};
Insert: {
"id"?: string;
"checklist_id": string;
"storage_path": string;
"mime_type": string;
"byte_size": number;
"uploaded_by": string;
"created_at"?: string;
};
Update: {
"id"?: string;
"checklist_id"?: string;
"storage_path"?: string;
"mime_type"?: string;
"byte_size"?: number;
"uploaded_by"?: string;
"created_at"?: string;
};
Relationships: [];
};
"checklists": {
Row: {
"id": string;
"tenancy_id": string;
"kind": string;
"notes": string | null;
"completed_at": string | null;
"completed_by": string | null;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"kind": string;
"notes"?: string | null;
"completed_at"?: string | null;
"completed_by"?: string | null;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"kind"?: string;
"notes"?: string | null;
"completed_at"?: string | null;
"completed_by"?: string | null;
};
Relationships: [];
};
"deposit_deductions": {
Row: {
"id": string;
"deposit_id": string;
"amount": number;
"reason": string;
};
Insert: {
"id"?: string;
"deposit_id": string;
"amount": number;
"reason": string;
};
Update: {
"id"?: string;
"deposit_id"?: string;
"amount"?: number;
"reason"?: string;
};
Relationships: [];
};
"deposits": {
Row: {
"id": string;
"tenancy_id": string;
"amount_received": number;
"received_on": string;
"status": string;
"settled_on": string | null;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"amount_received": number;
"received_on": string;
"status"?: string;
"settled_on"?: string | null;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"amount_received"?: number;
"received_on"?: string;
"status"?: string;
"settled_on"?: string | null;
};
Relationships: [];
};
"notices": {
Row: {
"id": string;
"title": string;
"body": string;
"pinned": boolean;
"is_public": boolean;
"created_by": string;
"created_at": string;
};
Insert: {
"id"?: string;
"title": string;
"body": string;
"pinned"?: boolean;
"is_public"?: boolean;
"created_by"?: string;
"created_at"?: string;
};
Update: {
"id"?: string;
"title"?: string;
"body"?: string;
"pinned"?: boolean;
"is_public"?: boolean;
"created_by"?: string;
"created_at"?: string;
};
Relationships: [];
};
"payment_voids": {
Row: {
"payment_id": string;
"reason": string;
"voided_by": string;
"voided_at": string;
};
Insert: {
"payment_id": string;
"reason": string;
"voided_by": string;
"voided_at"?: string;
};
Update: {
"payment_id"?: string;
"reason"?: string;
"voided_by"?: string;
"voided_at"?: string;
};
Relationships: [];
};
"payments": {
Row: {
"id": string;
"due_id": string;
"amount": number;
"payment_date": string;
"mode": string;
"upi_reference": string | null;
"receipt_number": string;
"receipt_snapshot": Json;
"request_id": string;
"recorded_by": string;
"created_at": string;
};
Insert: {
"id"?: string;
"due_id": string;
"amount": number;
"payment_date": string;
"mode": string;
"upi_reference"?: string | null;
"receipt_number": string;
"receipt_snapshot": Json;
"request_id": string;
"recorded_by": string;
"created_at"?: string;
};
Update: {
"id"?: string;
"due_id"?: string;
"amount"?: number;
"payment_date"?: string;
"mode"?: string;
"upi_reference"?: string | null;
"receipt_number"?: string;
"receipt_snapshot"?: Json;
"request_id"?: string;
"recorded_by"?: string;
"created_at"?: string;
};
Relationships: [];
};
"receipt_counters": {
Row: {
"prefix": string;
"last_value": number;
};
Insert: {
"prefix": string;
"last_value": number;
};
Update: {
"prefix"?: string;
"last_value"?: number;
};
Relationships: [];
};
"rent_dues": {
Row: {
"id": string;
"tenancy_id": string;
"period_start": string;
"period_end": string;
"due_date": string;
"amount": number;
"rate_snapshot": Json;
"created_at": string;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"period_start": string;
"period_end": string;
"due_date": string;
"amount": number;
"rate_snapshot"?: Json;
"created_at"?: string;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"period_start"?: string;
"period_end"?: string;
"due_date"?: string;
"amount"?: number;
"rate_snapshot"?: Json;
"created_at"?: string;
};
Relationships: [];
};
"rent_rates": {
Row: {
"sharing_type": number;
"monthly_amount": number;
};
Insert: {
"sharing_type": number;
"monthly_amount": number;
};
Update: {
"sharing_type"?: number;
"monthly_amount"?: number;
};
Relationships: [];
};
"resident_identity_secrets": {
Row: {
"resident_id": string;
"ciphertext": string;
"key_version": number;
};
Insert: {
"resident_id": string;
"ciphertext": string;
"key_version"?: number;
};
Update: {
"resident_id"?: string;
"ciphertext"?: string;
"key_version"?: number;
};
Relationships: [];
};
"residents": {
Row: {
"id": string;
"name": string;
"phone": string;
"guardian_name": string;
"guardian_phone": string;
"college_or_workplace": string | null;
"id_type": string;
"id_last_four": string;
"created_at": string;
};
Insert: {
"id"?: string;
"name": string;
"phone": string;
"guardian_name": string;
"guardian_phone": string;
"college_or_workplace"?: string | null;
"id_type": string;
"id_last_four": string;
"created_at"?: string;
};
Update: {
"id"?: string;
"name"?: string;
"phone"?: string;
"guardian_name"?: string;
"guardian_phone"?: string;
"college_or_workplace"?: string | null;
"id_type"?: string;
"id_last_four"?: string;
"created_at"?: string;
};
Relationships: [];
};
"rooms": {
Row: {
"id": number;
"floor": number;
};
Insert: {
"id": number;
"floor": number;
};
Update: {
"id"?: number;
"floor"?: number;
};
Relationships: [];
};
"rules_acceptances": {
Row: {
"id": string;
"tenancy_id": string;
"rules_version_id": string;
"accepted_on": string;
"recorded_by": string;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"rules_version_id": string;
"accepted_on": string;
"recorded_by"?: string;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"rules_version_id"?: string;
"accepted_on"?: string;
"recorded_by"?: string;
};
Relationships: [];
};
"rules_versions": {
Row: {
"id": string;
"version": string;
"content": string;
"effective_on": string;
"created_at": string;
};
Insert: {
"id"?: string;
"version": string;
"content": string;
"effective_on": string;
"created_at"?: string;
};
Update: {
"id"?: string;
"version"?: string;
"content"?: string;
"effective_on"?: string;
"created_at"?: string;
};
Relationships: [];
};
"settings": {
Row: {
"id": boolean;
"pg_name": string;
"billing_cycle": string;
"due_day": number;
"prorate_mid_month": boolean;
"transfer_rent_behavior": string;
"store_full_id_numbers": boolean;
"enforce_admin_mfa": boolean;
"timezone": string;
"show_room_availability": boolean;
};
Insert: {
"id"?: boolean;
"pg_name"?: string;
"billing_cycle"?: string;
"due_day"?: number;
"prorate_mid_month"?: boolean;
"transfer_rent_behavior"?: string;
"store_full_id_numbers"?: boolean;
"enforce_admin_mfa"?: boolean;
"timezone"?: string;
"show_room_availability"?: boolean;
};
Update: {
"id"?: boolean;
"pg_name"?: string;
"billing_cycle"?: string;
"due_day"?: number;
"prorate_mid_month"?: boolean;
"transfer_rent_behavior"?: string;
"store_full_id_numbers"?: boolean;
"enforce_admin_mfa"?: boolean;
"timezone"?: string;
"show_room_availability"?: boolean;
};
Relationships: [];
};
"staff_profiles": {
Row: {
"user_id": string;
"display_name": string;
"role": string;
"enabled": boolean;
"created_at": string;
};
Insert: {
"user_id": string;
"display_name": string;
"role": string;
"enabled"?: boolean;
"created_at"?: string;
};
Update: {
"user_id"?: string;
"display_name"?: string;
"role"?: string;
"enabled"?: boolean;
"created_at"?: string;
};
Relationships: [];
};
"tenancies": {
Row: {
"id": string;
"resident_id": string;
"move_in_date": string;
"move_out_date": string | null;
"rent_override": number | null;
"created_at": string;
};
Insert: {
"id"?: string;
"resident_id": string;
"move_in_date": string;
"move_out_date"?: string | null;
"rent_override"?: number | null;
"created_at"?: string;
};
Update: {
"id"?: string;
"resident_id"?: string;
"move_in_date"?: string;
"move_out_date"?: string | null;
"rent_override"?: number | null;
"created_at"?: string;
};
Relationships: [];
};
"tenancy_rates": {
Row: {
"id": string;
"tenancy_id": string;
"effective_from": string;
"monthly_amount": number;
"source": string;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"effective_from": string;
"monthly_amount": number;
"source": string;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"effective_from"?: string;
"monthly_amount"?: number;
"source"?: string;
};
Relationships: [];
};
"vacate_requests": {
Row: {
"id": string;
"tenancy_id": string;
"notice_date": string;
"intended_move_out_date": string;
"status": string;
"recorded_by": string;
};
Insert: {
"id"?: string;
"tenancy_id": string;
"notice_date": string;
"intended_move_out_date": string;
"status"?: string;
"recorded_by": string;
};
Update: {
"id"?: string;
"tenancy_id"?: string;
"notice_date"?: string;
"intended_move_out_date"?: string;
"status"?: string;
"recorded_by"?: string;
};
Relationships: [];
};
};
Views: {
"bed_status": {
Row: {
"id": string | null;
"room_id": number | null;
"label": string | null;
"cupboard_number": string | null;
"enabled": boolean | null;
"tenancy_id": string | null;
"status": string | null;
};
Relationships: [];
};
"deposit_balances": {
Row: {
"id": string | null;
"tenancy_id": string | null;
"amount_received": number | null;
"received_on": string | null;
"status": string | null;
"settled_on": string | null;
"deductions": number | null;
"refund_amount": number | null;
};
Relationships: [];
};
"due_balances": {
Row: {
"id": string | null;
"tenancy_id": string | null;
"period_start": string | null;
"period_end": string | null;
"due_date": string | null;
"amount": number | null;
"rate_snapshot": Json | null;
"created_at": string | null;
"paid_amount": number | null;
"pending_amount": number | null;
"status": string | null;
};
Relationships: [];
};
"public_notices": {
Row: {
"id": string | null;
"title": string | null;
"body": string | null;
"pinned": boolean | null;
"created_at": string | null;
};
Relationships: [];
};
"rent_directory": {
Row: {
"id": string | null;
"tenancy_id": string | null;
"period_start": string | null;
"period_end": string | null;
"due_date": string | null;
"amount": number | null;
"rate_snapshot": Json | null;
"created_at": string | null;
"paid_amount": number | null;
"pending_amount": number | null;
"status": string | null;
"resident_name": string | null;
"room_id": number | null;
"floor": number | null;
"bed_label": string | null;
};
Relationships: [];
};
"resident_directory": {
Row: {
"id": string | null;
"name": string | null;
"phone": string | null;
"guardian_name": string | null;
"guardian_phone": string | null;
"college_or_workplace": string | null;
"id_type": string | null;
"id_last_four": string | null;
"created_at": string | null;
"status": string | null;
"tenancy_id": string | null;
"move_in_date": string | null;
"rent_override": number | null;
"bed_id": string | null;
"room_id": number | null;
"bed_label": string | null;
"cupboard_number": string | null;
};
Relationships: [];
};
"resident_status": {
Row: {
"id": string | null;
"status": string | null;
};
Relationships: [];
};
};
Functions: {
"add_deposit_deduction": { Args: {"p_deposit_id": string;"p_amount": number;"p_reason": string;}; Returns: string; };
"cancel_vacate_notice": { Args: {"p_tenancy_id": string;}; Returns: undefined; };
"complete_move_out": { Args: {"p_tenancy_id": string;"p_date": string;}; Returns: undefined; };
"configure_beds": { Args: {"p_room_id": number;"p_beds": Json;}; Returns: undefined; };
"generate_dues": { Args: {"p_month": string;}; Returns: number; };
"monthly_report": { Args: {"p_month": string;}; Returns: Json; };
"notice_authors": { Args: {}; Returns: {"user_id":string;"display_name":string;}[]; };
"public_room_availability": { Args: {}; Returns: {"granularity":string;"floor":number;"room_number":number;"sharing_type":number;"bed_count":number;"free_beds":number;"rent_per_bed":number;}[]; };
"public_vacancies": { Args: {}; Returns: {"sharing_type":number;"monthly_rent":number;"vacant_beds":number;}[]; };
"record_deposit": { Args: {"p_tenancy_id": string;"p_amount": number;"p_received_on": string;}; Returns: string; };
"record_payment": { Args: {"p_due_id": string;"p_amount": number;"p_payment_date": string;"p_mode": string;"p_request_id": string;"p_upi_reference"?: string | null;}; Returns: Database["public"]["Tables"]["payments"]["Row"]; };
"record_vacate_notice": { Args: {"p_tenancy_id": string;"p_intended_date": string;}; Returns: string; };
"register_warden": { Args: {"p_user_id": string;"p_name": string;}; Returns: undefined; };
"remove_deposit_deduction": { Args: {"p_deduction_id": string;}; Returns: undefined; };
"save_checklist": { Args: {"p_tenancy_id": string;"p_kind": string;"p_notes": string;"p_items": Json;"p_complete": boolean;}; Returns: string; };
"save_resident_identity": { Args: {"p_resident_id": string;"p_expected_type": string;"p_expected_last_four": string;"p_ciphertext": string;}; Returns: undefined; };
"set_tenancy_override": { Args: {"p_tenancy_id": string;"p_amount": number;"p_effective": string;}; Returns: undefined; };
"set_warden_enabled": { Args: {"p_user_id": string;"p_enabled": boolean;}; Returns: undefined; };
"settle_deposit": { Args: {"p_deposit_id": string;"p_settled_on": string;}; Returns: undefined; };
"staff_access_context": { Args: {}; Returns: {"user_id":string;"display_name":string;"role":string;"enabled":boolean;"requires_mfa":boolean;"aal":string;}[]; };
"start_tenancy": { Args: {"p_resident_id": string;"p_bed_id": string;"p_move_in": string;"p_override"?: number | null;}; Returns: string; };
"transfer_bed": { Args: {"p_tenancy_id": string;"p_bed_id": string;"p_date": string;}; Returns: undefined; };
"void_payment": { Args: {"p_payment_id": string;"p_reason": string;}; Returns: undefined; };
}; Enums: { [_ in never]: never }; CompositeTypes: { [_ in never]: never }; }; };
