package com.unistay.desk.data.supabase

import com.unistay.desk.data.model.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

data class DashboardBundle(
    val bedsConfigured: Int,
    val bedsOccupied: Int,
    val bedsVacant: Int,
    val bedsOnNotice: Int,
    val pendingDuesCount: Int,
    val overdueDuesCount: Int,
    val pendingDuesAmount: Double,
    val activeNoticesCount: Int,
    val recentNotices: List<NoticeRow>,
    val openVacateCount: Int,
    val activeResidentsCount: Int,
)

data class RoomBundle(
    val rooms: List<RoomRow>,
    val beds: List<BedStatusRow>,
    val rates: List<RentRate>,
)

data class StayDetailBundle(
    val tenancy: TenancyRow,
    val deposit: DepositBalanceRow?,
    val deductions: List<DepositDeductionRow>,
    val checklists: List<ChecklistRow>,
    val checklistItems: List<ChecklistItemRow>,
    val checklistPhotos: List<ChecklistPhotoRow>,
    val rulesVersions: List<RulesVersionRow>,
    val acceptances: List<RulesAcceptanceRow>,
)

data class ReceiptDetailBundle(
    val payment: PaymentRow,
    val voidRow: PaymentVoidRow?,
)

class UniStayRepository(private val rest: SupabaseRestClient) {

    suspend fun fetchStaffAccessContext(): StaffAccessContext? {
        val list = rest.rpc("staff_access_context", ListSerializer(StaffAccessContext.serializer()))
        return list.firstOrNull()
    }

    suspend fun loadDashboard(): DashboardBundle = coroutineScope {
        val bedsDef = async {
            rest.get("bed_status", "select=*&enabled=eq.true", ListSerializer(BedStatusRow.serializer()))
        }
        val duesDef = async {
            rest.get("rent_directory", "select=*&status=in.(pending,partial,overdue)", ListSerializer(RentDirectoryRow.serializer()))
        }
        val noticesDef = async {
            rest.get("notices", "select=*&order=pinned.desc,created_at.desc&limit=5", ListSerializer(NoticeRow.serializer()))
        }
        val allNoticesCountDef = async {
            rest.get("notices", "select=id", ListSerializer(NoticeIdOnly.serializer()))
        }
        val vacateDef = async {
            rest.get("vacate_requests", "select=*&status=eq.open", ListSerializer(VacateRequestRow.serializer()))
        }
        val residentsDef = async {
            rest.get("resident_directory", "select=*&tenancy_id=not.is.null", ListSerializer(ResidentDirectoryRow.serializer()))
        }

        val beds = bedsDef.await()
        val openDues = duesDef.await()
        val notices = noticesDef.await()
        val totalNotices = allNoticesCountDef.await().size
        val openVacates = vacateDef.await()
        val activeResidents = residentsDef.await()

        val occupied = beds.count { it.status != "vacant" }
        val onNotice = beds.count { it.status == "notice_period" }
        DashboardBundle(
            bedsConfigured = beds.size,
            bedsOccupied = occupied,
            bedsVacant = beds.size - occupied,
            bedsOnNotice = onNotice,
            pendingDuesCount = openDues.size,
            overdueDuesCount = openDues.count { it.status == "overdue" },
            pendingDuesAmount = openDues.sumOf { it.pendingAmount },
            activeNoticesCount = totalNotices,
            recentNotices = notices,
            openVacateCount = openVacates.size,
            activeResidentsCount = activeResidents.size,
        )
    }

    // 2. Residents
    suspend fun loadResidents(search: String = ""): List<ResidentDirectoryRow> {
        val query = buildString {
            append("select=*&order=name.asc")
            val trimmed = search.trim()
            if (trimmed.isNotEmpty()) {
                val escaped = encode("%${trimmed.replace(",", " ")}%")
                append("&or=(name.ilike.$escaped,phone.ilike.$escaped,id_last_four.ilike.$escaped)")
            }
        }
        return rest.get("resident_directory", query, ListSerializer(ResidentDirectoryRow.serializer()))
    }

    suspend fun createResident(payload: ResidentUpsertPayload): ResidentRow {
        val rows = rest.insert(
            table = "residents",
            body = payload,
            bodySerializer = ResidentUpsertPayload.serializer(),
            responseSerializer = ListSerializer(ResidentRow.serializer()),
        )
        return rows.firstOrNull() ?: throw ApiException("Resident could not be saved.")
    }

    suspend fun updateResident(id: String, payload: ResidentUpsertPayload) {
        rest.patchUnit(
            table = "residents",
            filterQuery = "id=eq.${encode(id)}",
            body = payload,
            bodySerializer = ResidentUpsertPayload.serializer(),
        )
    }

    suspend fun loadResidentHistory(residentId: String): Pair<List<TenancyRow>, List<BedAllocationRow>> = coroutineScope {
        val tenancies = rest.get(
            "tenancies",
            "select=*&resident_id=eq.${encode(residentId)}&order=move_in_date.desc",
            ListSerializer(TenancyRow.serializer()),
        )
        val allocations = if (tenancies.isEmpty()) {
            emptyList()
        } else {
            val ids = tenancies.joinToString(",") { it.id }
            rest.get(
                "bed_allocations",
                "select=*&tenancy_id=in.($ids)&order=starts_on.desc",
                ListSerializer(BedAllocationRow.serializer()),
            )
        }
        tenancies to allocations
    }

    // 3. Rooms & Beds
    suspend fun loadRooms(): RoomBundle = coroutineScope {
        val roomsDef = async { rest.get("rooms", "select=*&order=id.asc", ListSerializer(RoomRow.serializer())) }
        val bedsDef = async {
            rest.get("bed_status", "select=*&enabled=eq.true&order=room_id.asc,label.asc", ListSerializer(BedStatusRow.serializer()))
        }
        val ratesDef = async { rest.get("rent_rates", "select=*&order=sharing_type.asc", ListSerializer(RentRate.serializer())) }
        RoomBundle(roomsDef.await(), bedsDef.await(), ratesDef.await())
    }

    suspend fun configureBeds(roomId: Int, beds: List<BedConfigItem>) {
        rest.rpcUnit("configure_beds", ConfigureBedsRpc(roomId, beds), ConfigureBedsRpc.serializer())
    }

    // 4. Tenancies
    suspend fun startTenancy(residentId: String, bedId: String, moveInDate: String, rentOverride: Double?) {
        rest.rpcUnit(
            "start_tenancy",
            StartTenancyRpc(residentId, bedId, moveInDate, rentOverride),
            StartTenancyRpc.serializer(),
        )
    }

    suspend fun transferBed(tenancyId: String, bedId: String, date: String) {
        rest.rpcUnit(
            "transfer_bed",
            TransferBedRpc(tenancyId, bedId, date),
            TransferBedRpc.serializer(),
        )
    }

    // 5. Vacate Pipeline & Stay Details
    suspend fun loadVacateRequests(): List<VacateRequestRow> =
        rest.get("vacate_requests", "select=*&order=status.asc,intended_move_out_date.asc", ListSerializer(VacateRequestRow.serializer()))

    suspend fun loadTenancies(): List<TenancyRow> =
        rest.get("tenancies", "select=*&order=move_in_date.desc", ListSerializer(TenancyRow.serializer()))

    suspend fun recordVacateNotice(tenancyId: String, intendedDate: String) {
        rest.rpcUnit(
            "record_vacate_notice",
            RecordVacateNoticeRpc(tenancyId, intendedDate),
            RecordVacateNoticeRpc.serializer(),
        )
    }

    suspend fun cancelVacateNotice(tenancyId: String) {
        rest.rpcUnit(
            "cancel_vacate_notice",
            CancelVacateNoticeRpc(tenancyId),
            CancelVacateNoticeRpc.serializer(),
        )
    }

    suspend fun completeMoveOut(tenancyId: String, checkoutDate: String) {
        rest.rpcUnit(
            "complete_move_out",
            CompleteMoveOutRpc(tenancyId, checkoutDate),
            CompleteMoveOutRpc.serializer(),
        )
    }

    suspend fun loadStayDetail(tenancyId: String): StayDetailBundle = coroutineScope {
        val tenancyDef = async {
            rest.get("tenancies", "select=*&id=eq.${encode(tenancyId)}", ListSerializer(TenancyRow.serializer()))
                .firstOrNull() ?: throw ApiException("Tenancy not found.")
        }
        val depositDef = async {
            runCatching {
                rest.get("deposit_balances", "select=*&tenancy_id=eq.${encode(tenancyId)}", ListSerializer(DepositBalanceRow.serializer()))
                    .firstOrNull()
            }.getOrNull()
        }
        val checklistsDef = async {
            rest.get("checklists", "select=*&tenancy_id=eq.${encode(tenancyId)}", ListSerializer(ChecklistRow.serializer()))
        }
        val rulesDef = async {
            rest.get("rules_versions", "select=*&order=effective_on.desc&limit=100", ListSerializer(RulesVersionRow.serializer()))
        }
        val acceptancesDef = async {
            rest.get("rules_acceptances", "select=*&tenancy_id=eq.${encode(tenancyId)}", ListSerializer(RulesAcceptanceRow.serializer()))
        }

        val tenancy = tenancyDef.await()
        val deposit = depositDef.await()
        val checklists = checklistsDef.await()
        val deductions = if (deposit != null) {
            runCatching {
                rest.get("deposit_deductions", "select=*&deposit_id=eq.${encode(deposit.id)}", ListSerializer(DepositDeductionRow.serializer()))
            }.getOrDefault(emptyList())
        } else {
            emptyList()
        }
        val cids = checklists.joinToString(",") { it.id }
        val items = if (cids.isNotEmpty()) {
            rest.get("checklist_items", "select=*&checklist_id=in.($cids)", ListSerializer(ChecklistItemRow.serializer()))
        } else {
            emptyList()
        }
        val photos = if (cids.isNotEmpty()) {
            rest.get("checklist_photos", "select=id,checklist_id,created_at&checklist_id=in.($cids)&order=created_at.asc", ListSerializer(ChecklistPhotoRow.serializer()))
        } else {
            emptyList()
        }
        StayDetailBundle(
            tenancy = tenancy,
            deposit = deposit,
            deductions = deductions,
            checklists = checklists,
            checklistItems = items,
            checklistPhotos = photos,
            rulesVersions = rulesDef.await(),
            acceptances = acceptancesDef.await(),
        )
    }

    suspend fun recordDeposit(tenancyId: String, amount: Double, receivedOn: String) {
        rest.rpcUnit("record_deposit", RecordDepositRpc(tenancyId, amount, receivedOn), RecordDepositRpc.serializer())
    }

    suspend fun addDepositDeduction(depositId: String, amount: Double, reason: String) {
        rest.rpcUnit("add_deposit_deduction", AddDepositDeductionRpc(depositId, amount, reason), AddDepositDeductionRpc.serializer())
    }

    suspend fun removeDepositDeduction(deductionId: String) {
        rest.rpcUnit("remove_deposit_deduction", RemoveDepositDeductionRpc(deductionId), RemoveDepositDeductionRpc.serializer())
    }

    suspend fun settleDeposit(depositId: String, settledOn: String) {
        rest.rpcUnit("settle_deposit", SettleDepositRpc(depositId, settledOn), SettleDepositRpc.serializer())
    }

    suspend fun setTenancyOverride(tenancyId: String, amount: Double, effective: String) {
        rest.rpcUnit("set_tenancy_override", SetTenancyOverrideRpc(tenancyId, amount, effective), SetTenancyOverrideRpc.serializer())
    }

    suspend fun saveChecklist(
        tenancyId: String,
        kind: String,
        notes: String,
        items: List<ChecklistPayloadItem>,
        complete: Boolean,
    ) {
        rest.rpcUnit("save_checklist", SaveChecklistRpc(tenancyId, kind, notes, items, complete), SaveChecklistRpc.serializer())
    }

    // 6. Billing & Voids
    suspend fun loadRentDirectory(month: String, floor: Int?, status: String?): List<RentDirectoryRow> {
        val monthStart = "$month-01"
        val monthEnd = java.time.YearMonth.parse(month).plusMonths(1).atDay(1).toString()
        val query = buildString {
            append("select=*&period_start=gte.$monthStart&period_start=lt.$monthEnd")
            if (floor != null) append("&floor=eq.$floor")
            if (!status.isNullOrBlank() && status != "all") append("&status=eq.${encode(status)}")
            append("&order=due_date.asc,resident_name.asc")
        }
        return rest.get("rent_directory", query, ListSerializer(RentDirectoryRow.serializer()))
    }

    suspend fun loadPaymentsForDue(dueId: String): Pair<List<PaymentRow>, Map<String, PaymentVoidRow>> {
        val payments = rest.get(
            "payments",
            "select=*&due_id=eq.${encode(dueId)}&order=created_at.desc",
            ListSerializer(PaymentRow.serializer()),
        )
        if (payments.isEmpty()) return emptyList<PaymentRow>() to emptyMap()
        val ids = payments.joinToString(",") { it.id }
        val voids = rest.get(
            "payment_voids",
            "select=*&payment_id=in.($ids)",
            ListSerializer(PaymentVoidRow.serializer()),
        )
        return payments to voids.associateBy { it.paymentId }
    }

    suspend fun loadReceiptDetail(paymentId: String): ReceiptDetailBundle = coroutineScope {
        val pDef = async {
            rest.get("payments", "select=*&id=eq.${encode(paymentId)}", ListSerializer(PaymentRow.serializer()))
                .firstOrNull() ?: throw ApiException("Receipt not found.")
        }
        val vDef = async {
            rest.get("payment_voids", "select=*&payment_id=eq.${encode(paymentId)}", ListSerializer(PaymentVoidRow.serializer()))
                .firstOrNull()
        }
        ReceiptDetailBundle(pDef.await(), vDef.await())
    }

    suspend fun generateDues(month: String): Int =
        rest.rpc(
            "generate_dues",
            GenerateDuesRpc("$month-01"),
            GenerateDuesRpc.serializer(),
            Int.serializer(),
        )

    suspend fun recordPayment(payload: RecordPaymentRpc): PaymentRow =
        rest.rpc("record_payment", payload, RecordPaymentRpc.serializer(), PaymentRow.serializer())

    suspend fun voidPayment(paymentId: String, reason: String) {
        rest.rpcUnit("void_payment", VoidPaymentRpc(paymentId, reason.trim()), VoidPaymentRpc.serializer())
    }

    // 7. Notices
    suspend fun loadNotices(): Pair<List<NoticeRow>, Map<String, String>> = coroutineScope {
        val noticesDef = async {
            rest.get("notices", "select=*&order=pinned.desc,created_at.desc", ListSerializer(NoticeRow.serializer()))
        }
        val authorsDef = async {
            runCatching { rest.rpc("notice_authors", ListSerializer(NoticeAuthor.serializer())) }.getOrDefault(emptyList())
        }
        noticesDef.await() to authorsDef.await().associate { it.userId to it.displayName }
    }

    suspend fun saveNotice(id: String?, payload: NoticeUpsertPayload) {
        if (id == null) {
            rest.insert("notices", payload, NoticeUpsertPayload.serializer(), ListSerializer(NoticeRow.serializer()))
        } else {
            rest.patchUnit("notices", "id=eq.${encode(id)}", payload, NoticeUpsertPayload.serializer())
        }
    }

    suspend fun deleteNotice(id: String) {
        rest.deleteUnit("notices", "id=eq.${encode(id)}")
    }

    // 8. Financial Reports
    suspend fun loadMonthlyReport(month: String): MonthlyReport =
        rest.rpc(
            "monthly_report",
            MonthlyReportRpc("$month-01"),
            MonthlyReportRpc.serializer(),
            MonthlyReport.serializer(),
        )

    // 9. Rules
    suspend fun loadRules(): Pair<List<RulesVersionRow>, List<RulesAcceptanceRow>> = coroutineScope {
        val versionsDef = async {
            rest.get("rules_versions", "select=*&order=effective_on.desc,created_at.desc", ListSerializer(RulesVersionRow.serializer()))
        }
        val acceptancesDef = async {
            rest.get("rules_acceptances", "select=*&order=accepted_on.desc", ListSerializer(RulesAcceptanceRow.serializer()))
        }
        versionsDef.await() to acceptancesDef.await()
    }

    suspend fun publishRules(version: String, content: String, effectiveOn: String) {
        rest.insert(
            "rules_versions",
            RulesVersionInsertPayload(version.trim(), content.trim(), effectiveOn.trim()),
            RulesVersionInsertPayload.serializer(),
            ListSerializer(RulesVersionRow.serializer()),
        )
    }

    suspend fun acceptRules(tenancyId: String, rulesVersionId: String, acceptedOn: String) {
        rest.insert(
            "rules_acceptances",
            RulesAcceptanceInsertPayload(tenancyId, rulesVersionId, acceptedOn),
            RulesAcceptanceInsertPayload.serializer(),
            ListSerializer(RulesAcceptanceRow.serializer()),
        )
    }

    // 10. Staff Management
    suspend fun loadStaffProfiles(): List<StaffProfileRow> =
        rest.get("staff_profiles", "select=*&order=role.asc,display_name.asc", ListSerializer(StaffProfileRow.serializer()))

    suspend fun setWardenEnabled(userId: String, enabled: Boolean) {
        rest.rpcUnit("set_warden_enabled", SetWardenEnabledRpc(userId, enabled), SetWardenEnabledRpc.serializer())
    }

    // 11. Settings & Rates
    suspend fun loadSettings(): Pair<SettingsRow, List<RentRate>> = coroutineScope {
        val settingsDef = async {
            rest.get("settings", "select=*&limit=1", ListSerializer(SettingsRow.serializer()))
                .firstOrNull() ?: SettingsRow()
        }
        val ratesDef = async {
            rest.get("rent_rates", "select=*&order=sharing_type.asc", ListSerializer(RentRate.serializer()))
        }
        settingsDef.await() to ratesDef.await()
    }

    suspend fun updateSettings(payload: SettingsUpdatePayload) {
        rest.patchUnit("settings", "id=eq.true", payload, SettingsUpdatePayload.serializer())
    }

    suspend fun upsertRentRate(sharingType: Int, monthlyAmount: Double) {
        rest.upsertUnit(
            table = "rent_rates",
            body = RentRate(sharingType, monthlyAmount),
            bodySerializer = RentRate.serializer(),
            onConflict = "sharing_type",
        )
    }

    private fun encode(value: String): String = URLEncoder.encode(value, StandardCharsets.UTF_8.name())

    @kotlinx.serialization.Serializable
    private data class NoticeIdOnly(val id: String)
}
