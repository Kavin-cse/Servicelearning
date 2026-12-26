package com.unistay.desk.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * Exact PostgREST RPC request payloads matching unistay-desk/supabase/migrations SQL files.
 */

@Serializable
data class BedConfigItem(
    val label: String,
    @SerialName("cupboard_number") val cupboardNumber: String,
)

@Serializable
data class ConfigureBedsRpc(
    @SerialName("p_room_id") val roomId: Int,
    @SerialName("p_beds") val beds: List<BedConfigItem>,
)

@Serializable
data class StartTenancyRpc(
    @SerialName("p_resident_id") val residentId: String,
    @SerialName("p_bed_id") val bedId: String,
    @SerialName("p_move_in") val moveIn: String,
    @SerialName("p_override") val override: Double? = null,
)

@Serializable
data class TransferBedRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
    @SerialName("p_bed_id") val bedId: String,
    @SerialName("p_date") val date: String,
)

@Serializable
data class RecordVacateNoticeRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
    @SerialName("p_intended_date") val intendedDate: String,
)

@Serializable
data class CancelVacateNoticeRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
)

@Serializable
data class CompleteMoveOutRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
    @SerialName("p_date") val date: String,
)

@Serializable
data class GenerateDuesRpc(
    @SerialName("p_month") val month: String,
)

@Serializable
data class RecordPaymentRpc(
    @SerialName("p_due_id") val dueId: String,
    @SerialName("p_amount") val amount: Double,
    @SerialName("p_payment_date") val paymentDate: String,
    @SerialName("p_mode") val mode: String,
    @SerialName("p_request_id") val requestId: String,
    @SerialName("p_upi_reference") val upiReference: String? = null,
)

@Serializable
data class VoidPaymentRpc(
    @SerialName("p_payment_id") val paymentId: String,
    @SerialName("p_reason") val reason: String,
)

@Serializable
data class RecordDepositRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
    @SerialName("p_amount") val amount: Double,
    @SerialName("p_received_on") val receivedOn: String,
)

@Serializable
data class AddDepositDeductionRpc(
    @SerialName("p_deposit_id") val depositId: String,
    @SerialName("p_amount") val amount: Double,
    @SerialName("p_reason") val reason: String,
)

@Serializable
data class RemoveDepositDeductionRpc(
    @SerialName("p_deduction_id") val deductionId: String,
)

@Serializable
data class SettleDepositRpc(
    @SerialName("p_deposit_id") val depositId: String,
    @SerialName("p_settled_on") val settledOn: String,
)

@Serializable
data class SetTenancyOverrideRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
    @SerialName("p_amount") val amount: Double,
    @SerialName("p_effective") val effective: String,
)

@Serializable
data class ChecklistPayloadItem(
    val item: String,
    val condition: String,
    val notes: String,
)

@Serializable
data class SaveChecklistRpc(
    @SerialName("p_tenancy_id") val tenancyId: String,
    @SerialName("p_kind") val kind: String,
    @SerialName("p_notes") val notes: String,
    @SerialName("p_items") val items: List<ChecklistPayloadItem>,
    @SerialName("p_complete") val complete: Boolean,
)

@Serializable
data class MonthlyReportRpc(
    @SerialName("p_month") val month: String,
)

@Serializable
data class SetWardenEnabledRpc(
    @SerialName("p_user_id") val userId: String,
    @SerialName("p_enabled") val enabled: Boolean,
)

@Serializable
data class ResidentUpsertPayload(
    val name: String,
    val phone: String,
    @SerialName("guardian_name") val guardianName: String,
    @SerialName("guardian_phone") val guardianPhone: String,
    @SerialName("college_or_workplace") val collegeOrWorkplace: String? = null,
    @SerialName("id_type") val idType: String,
    @SerialName("id_last_four") val idLastFour: String,
)

@Serializable
data class NoticeUpsertPayload(
    val title: String,
    val body: String,
    val pinned: Boolean,
    @SerialName("is_public") val isPublic: Boolean,
)

@Serializable
data class RulesVersionInsertPayload(
    val version: String,
    val content: String,
    @SerialName("effective_on") val effectiveOn: String,
)

@Serializable
data class RulesAcceptanceInsertPayload(
    @SerialName("tenancy_id") val tenancyId: String,
    @SerialName("rules_version_id") val rulesVersionId: String,
    @SerialName("accepted_on") val acceptedOn: String,
)

@Serializable
data class SettingsUpdatePayload(
    @SerialName("pg_name") val pgName: String,
    @SerialName("billing_cycle") val billingCycle: String,
    @SerialName("due_day") val dueDay: Int,
    @SerialName("prorate_mid_month") val prorateMidMonth: Boolean,
    @SerialName("transfer_rent_behavior") val transferRentBehavior: String,
    @SerialName("enforce_admin_mfa") val enforceAdminMfa: Boolean,
    @SerialName("store_full_id_numbers") val storeFullIdNumbers: Boolean,
    @SerialName("show_room_availability") val showRoomAvailability: Boolean,
)
