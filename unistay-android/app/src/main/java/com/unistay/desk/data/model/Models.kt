package com.unistay.desk.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class StaffAccessContext(
    @SerialName("user_id") val userId: String,
    @SerialName("display_name") val displayName: String,
    val role: String,
    val enabled: Boolean,
    @SerialName("requires_mfa") val requiresMfa: Boolean,
    val aal: String,
) {
    val isOwner: Boolean get() = role == "admin"
    val roleLabel: String get() = if (role == "admin") "Owner" else "Warden"
    val needsMfaChallenge: Boolean get() = requiresMfa && aal != "aal2"
}

@Serializable
data class SettingsRow(
    val id: Boolean = true,
    @SerialName("pg_name") val pgName: String = "Unistay Boys PG",
    @SerialName("billing_cycle") val billingCycle: String = "calendar_month",
    @SerialName("due_day") val dueDay: Int = 5,
    @SerialName("prorate_mid_month") val prorateMidMonth: Boolean = false,
    @SerialName("transfer_rent_behavior") val transferRentBehavior: String = "next_due_month",
    @SerialName("store_full_id_numbers") val storeFullIdNumbers: Boolean = false,
    @SerialName("enforce_admin_mfa") val enforceAdminMfa: Boolean = false,
    @SerialName("show_room_availability") val showRoomAvailability: Boolean = true,
    val timezone: String = "Asia/Kolkata",
)

@Serializable
data class RentRate(
    @SerialName("sharing_type") val sharingType: Int,
    @SerialName("monthly_amount") val monthlyAmount: Double,
)

@Serializable
data class RoomRow(
    val id: Int,
    val floor: Int,
)

@Serializable
data class BedStatusRow(
    val id: String,
    @SerialName("room_id") val roomId: Int,
    val label: String,
    @SerialName("cupboard_number") val cupboardNumber: String,
    val enabled: Boolean,
    @SerialName("tenancy_id") val tenancyId: String? = null,
    val status: String,
)

@Serializable
data class ResidentRow(
    val id: String,
    val name: String,
    val phone: String,
    @SerialName("guardian_name") val guardianName: String,
    @SerialName("guardian_phone") val guardianPhone: String,
    @SerialName("college_or_workplace") val collegeOrWorkplace: String? = null,
    @SerialName("id_type") val idType: String,
    @SerialName("id_last_four") val idLastFour: String,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class ResidentDirectoryRow(
    val id: String,
    val name: String,
    val phone: String,
    @SerialName("guardian_name") val guardianName: String,
    @SerialName("guardian_phone") val guardianPhone: String,
    @SerialName("college_or_workplace") val collegeOrWorkplace: String? = null,
    @SerialName("id_type") val idType: String,
    @SerialName("id_last_four") val idLastFour: String,
    val status: String,
    @SerialName("tenancy_id") val tenancyId: String? = null,
    @SerialName("move_in_date") val moveInDate: String? = null,
    @SerialName("rent_override") val rentOverride: Double? = null,
    @SerialName("bed_id") val bedId: String? = null,
    @SerialName("room_id") val roomId: Int? = null,
    @SerialName("bed_label") val bedLabel: String? = null,
    @SerialName("cupboard_number") val cupboardNumber: String? = null,
)

@Serializable
data class TenancyRow(
    val id: String,
    @SerialName("resident_id") val residentId: String,
    @SerialName("move_in_date") val moveInDate: String,
    @SerialName("move_out_date") val moveOutDate: String? = null,
    @SerialName("rent_override") val rentOverride: Double? = null,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class BedAllocationRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    @SerialName("bed_id") val bedId: String,
    @SerialName("starts_on") val startsOn: String,
    @SerialName("ends_on") val endsOn: String? = null,
)

@Serializable
data class VacateRequestRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    @SerialName("notice_date") val noticeDate: String,
    @SerialName("intended_move_out_date") val intendedMoveOutDate: String,
    val status: String,
    @SerialName("recorded_by") val recordedBy: String,
)

@Serializable
data class RentDirectoryRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    @SerialName("period_start") val periodStart: String,
    @SerialName("period_end") val periodEnd: String,
    @SerialName("due_date") val dueDate: String,
    val amount: Double,
    @SerialName("paid_amount") val paidAmount: Double,
    @SerialName("pending_amount") val pendingAmount: Double,
    val status: String,
    @SerialName("resident_name") val residentName: String,
    @SerialName("room_id") val roomId: Int? = null,
    val floor: Int? = null,
    @SerialName("bed_label") val bedLabel: String? = null,
)

@Serializable
data class PaymentRow(
    val id: String,
    @SerialName("due_id") val dueId: String,
    val amount: Double,
    @SerialName("payment_date") val paymentDate: String,
    val mode: String,
    @SerialName("upi_reference") val upiReference: String? = null,
    @SerialName("receipt_number") val receiptNumber: String,
    @SerialName("receipt_snapshot") val receiptSnapshot: JsonObject = JsonObject(emptyMap()),
    @SerialName("request_id") val requestId: String,
    @SerialName("recorded_by") val recordedBy: String,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class PaymentVoidRow(
    @SerialName("payment_id") val paymentId: String,
    val reason: String,
    @SerialName("voided_by") val voidedBy: String,
    @SerialName("voided_at") val voidedAt: String,
)

@Serializable
data class DepositBalanceRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    @SerialName("amount_received") val amountReceived: Double,
    @SerialName("received_on") val receivedOn: String,
    val status: String,
    @SerialName("settled_on") val settledOn: String? = null,
    val deductions: Double = 0.0,
    @SerialName("refund_amount") val refundAmount: Double = 0.0,
)

@Serializable
data class DepositDeductionRow(
    val id: String,
    @SerialName("deposit_id") val depositId: String,
    val amount: Double,
    val reason: String,
)

@Serializable
data class ChecklistRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    val kind: String,
    val notes: String? = null,
    @SerialName("completed_at") val completedAt: String? = null,
    @SerialName("completed_by") val completedBy: String? = null,
)

@Serializable
data class ChecklistItemRow(
    val id: String? = null,
    @SerialName("checklist_id") val checklistId: String? = null,
    val item: String,
    val condition: String,
    val notes: String? = null,
)

@Serializable
data class ChecklistPhotoRow(
    val id: String,
    @SerialName("checklist_id") val checklistId: String,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class NoticeRow(
    val id: String,
    val title: String,
    val body: String,
    val pinned: Boolean,
    @SerialName("is_public") val isPublic: Boolean,
    @SerialName("created_by") val createdBy: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class NoticeAuthor(
    @SerialName("user_id") val userId: String,
    @SerialName("display_name") val displayName: String,
)

@Serializable
data class RulesVersionRow(
    val id: String,
    val version: String,
    val content: String,
    @SerialName("effective_on") val effectiveOn: String,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class RulesAcceptanceRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    @SerialName("rules_version_id") val rulesVersionId: String,
    @SerialName("accepted_on") val acceptedOn: String,
    @SerialName("recorded_by") val recordedBy: String? = null,
)

@Serializable
data class StaffProfileRow(
    @SerialName("user_id") val userId: String,
    @SerialName("display_name") val displayName: String,
    val role: String,
    val enabled: Boolean,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class ReportDueRow(
    val id: String,
    @SerialName("tenancy_id") val tenancyId: String,
    val resident: String,
    @SerialName("period_start") val periodStart: String,
    @SerialName("period_end") val periodEnd: String,
    @SerialName("due_date") val dueDate: String,
    val amount: Double,
    @SerialName("paid_amount") val paidAmount: Double,
    @SerialName("pending_amount") val pendingAmount: Double,
    val status: String,
)

@Serializable
data class ReportPaymentRow(
    val id: String,
    @SerialName("receipt_number") val receiptNumber: String,
    @SerialName("due_id") val dueId: String,
    val resident: String,
    val amount: Double,
    @SerialName("payment_date") val paymentDate: String,
    val mode: String,
    @SerialName("upi_reference") val upiReference: String? = null,
    @SerialName("void_reason") val voidReason: String? = null,
    @SerialName("voided_at") val voidedAt: String? = null,
)

@Serializable
data class ReportTrendPoint(
    val month: String,
    val collected: Double,
)

@Serializable
data class MonthlyReport(
    val month: String,
    @SerialName("as_of") val asOf: String,
    @SerialName("pg_name") val pgName: String,
    val collected: Double,
    val billed: Double,
    val pending: Double,
    val beds: Int,
    val occupied: Int,
    val vacant: Int,
    val occupancy: Double,
    val dues: List<ReportDueRow> = emptyList(),
    val payments: List<ReportPaymentRow> = emptyList(),
    val trend: List<ReportTrendPoint> = emptyList(),
)

@Serializable
data class MfaFactor(
    val id: String,
    @SerialName("factor_type") val factorType: String,
    val status: String,
    @SerialName("friendly_name") val friendlyName: String? = null,
)

@Serializable
data class AuthUser(
    val id: String,
    val email: String? = null,
    val factors: List<MfaFactor> = emptyList(),
)

@Serializable
data class AuthSession(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String,
    @SerialName("token_type") val tokenType: String = "bearer",
    @SerialName("expires_in") val expiresIn: Long = 3600,
    @SerialName("expires_at") val expiresAt: Long? = null,
    val user: AuthUser? = null,
)

@Serializable
data class MfaTotpDetails(
    @SerialName("qr_code") val qrCode: String = "",
    val secret: String = "",
    val uri: String = "",
)

@Serializable
data class MfaEnrollResponse(
    val id: String,
    val type: String,
    val totp: MfaTotpDetails,
)

@Serializable
data class MfaChallengeResponse(
    val id: String,
    @SerialName("expires_at") val expiresAt: Long? = null,
)
