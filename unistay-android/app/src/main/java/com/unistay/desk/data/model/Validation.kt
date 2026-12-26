package com.unistay.desk.data.model

import java.math.BigDecimal
import java.text.NumberFormat
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID

/**
 * Mirrors validation rules in unistay-desk/src/lib/validation/forms.ts,
 * src/lib/finance.ts, and src/lib/format.ts.
 */
object Validation {
    val IST_ZONE: ZoneId = ZoneId.of("Asia/Kolkata")
    private val DATE_FORMAT: DateTimeFormatter = DateTimeFormatter.ISO_LOCAL_DATE
    private val MONTH_FORMAT: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM")
    private val DISPLAY_DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.forLanguageTag("en-IN"))

    val PHONE_REGEX = Regex("^\\+?[0-9]{10,15}$")
    val ID_LAST_FOUR_REGEX = Regex("^[A-Za-z0-9]{4}$")
    val MONTH_REGEX = Regex("^\\d{4}-(0[1-9]|1[0-2])$")
    val TOTP_REGEX = Regex("^\\d{6}$")

    val ID_TYPES = listOf("aadhaar", "passport", "driving_licence", "voter_id", "other")
    val CHECKLIST_LABELS = listOf(
        "Room walls and floor",
        "Bed and mattress",
        "Cupboard and lock",
        "Keys and fittings",
    )
    val CHECKLIST_CONDITIONS = listOf("good", "damaged", "missing", "not_applicable")

    const val PUBLIC_NOTICE_PRIVACY_WARNING =
        "Public notices are visible to everyone. Do not include resident names, phone numbers, ID details or payment information."

    fun todayIST(): String = LocalDate.now(IST_ZONE).format(DATE_FORMAT)

    fun currentMonthIST(): String = YearMonth.now(IST_ZONE).format(MONTH_FORMAT)

    fun formatInr(value: Double, includePaise: Boolean = false): String {
        val nf = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("en-IN"))
        nf.maximumFractionDigits = if (includePaise) 2 else 0
        nf.minimumFractionDigits = if (includePaise && value % 1.0 != 0.0) 2 else 0
        return nf.format(value)
    }

    fun formatDateLabel(isoDate: String?): String {
        if (isoDate.isNullOrBlank()) return "—"
        return runCatching {
            LocalDate.parse(isoDate.take(10), DATE_FORMAT).format(DISPLAY_DATE)
        }.getOrDefault(isoDate)
    }

    fun isUuid(value: String): Boolean = runCatching { UUID.fromString(value.trim()) }.isSuccess

    fun parseIsoDate(value: String): LocalDate? = runCatching {
        LocalDate.parse(value.trim(), DATE_FORMAT)
    }.getOrNull()

    fun isValidMonth(value: String): Boolean {
        val trimmed = value.trim()
        return MONTH_REGEX.matches(trimmed) && trimmed >= "2000-01" && trimmed <= "2100-12"
    }

    fun parsePositiveMoney(raw: String): Double? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val bd = trimmed.toBigDecimalOrNull() ?: return null
        if (bd <= BigDecimal.ZERO || bd > BigDecimal("999999.99")) return null
        if (bd.stripTrailingZeros().scale() > 2) return null
        return bd.toDouble()
    }

    fun parseNonNegativeMoney(raw: String): Double? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val bd = trimmed.toBigDecimalOrNull() ?: return null
        if (bd < BigDecimal.ZERO || bd > BigDecimal("999999.99")) return null
        if (bd.stripTrailingZeros().scale() > 2) return null
        return bd.toDouble()
    }

    fun validatePassword(value: String): String? {
        if (value.length < 12) return "Use at least 12 characters."
        if (value.length > 128) return "Use 128 characters or fewer."
        if (!value.any { it.isLowerCase() }) return "Add a lowercase letter."
        if (!value.any { it.isUpperCase() }) return "Add an uppercase letter."
        if (!value.any { it.isDigit() }) return "Add a number."
        if (value.all { it.isLetterOrDigit() }) return "Add a symbol."
        return null
    }

    fun validateResident(
        name: String,
        phone: String,
        guardianName: String,
        guardianPhone: String,
        collegeOrWorkplace: String,
        idType: String,
        idLastFour: String,
    ): Result<ResidentUpsertPayload> {
        val n = name.trim()
        val p = phone.trim()
        val gn = guardianName.trim()
        val gp = guardianPhone.trim()
        val cw = collegeOrWorkplace.trim().ifEmpty { null }
        val last4 = idLastFour.trim()
        if (n.isEmpty() || n.length > 120) return Result.failure(IllegalArgumentException("Enter a resident name (1–120 characters)."))
        if (!PHONE_REGEX.matches(p)) return Result.failure(IllegalArgumentException("Phone: use 10–15 digits, optionally starting with +."))
        if (gn.isEmpty() || gn.length > 120) return Result.failure(IllegalArgumentException("Enter a guardian name (1–120 characters)."))
        if (!PHONE_REGEX.matches(gp)) return Result.failure(IllegalArgumentException("Guardian phone: use 10–15 digits, optionally starting with +."))
        if (cw != null && cw.length > 200) return Result.failure(IllegalArgumentException("College/workplace must be 200 characters or fewer."))
        if (idType !in ID_TYPES) return Result.failure(IllegalArgumentException("Select a valid ID type."))
        if (!ID_LAST_FOUR_REGEX.matches(last4)) return Result.failure(IllegalArgumentException("Enter only the final four alphanumeric characters."))
        return Result.success(
            ResidentUpsertPayload(
                name = n,
                phone = p,
                guardianName = gn,
                guardianPhone = gp,
                collegeOrWorkplace = cw,
                idType = idType,
                idLastFour = last4.uppercase(Locale.ROOT),
            ),
        )
    }

    fun validateRoomBeds(roomId: Int, beds: List<BedConfigItem>): String? {
        val floor = roomId / 100
        val unit = roomId % 100
        if (floor !in 1..6 || unit !in 1..8) return "Room must be on F1–F6, units 01–08."
        if (beds.size !in 1..12) return "Configure between 1 and 12 beds."
        if (beds.any { it.label.trim().isEmpty() || it.label.trim().length > 20 }) return "Bed labels must be 1–20 characters."
        if (beds.any { it.cupboardNumber.trim().isEmpty() || it.cupboardNumber.trim().length > 30 }) return "Cupboard numbers must be 1–30 characters."
        if (beds.map { it.label.trim() }.toSet().size != beds.size) return "Bed labels must be unique."
        if (beds.map { it.cupboardNumber.trim() }.toSet().size != beds.size) return "Cupboard numbers must be unique."
        return null
    }

    fun validatePayment(
        dueId: String,
        amountRaw: String,
        paymentDate: String,
        mode: String,
        requestId: String,
        upiReferenceRaw: String,
        maxOutstanding: Double? = null,
        todayIso: String = todayIST(),
    ): Result<RecordPaymentRpc> {
        if (!isUuid(dueId)) return Result.failure(IllegalArgumentException("Select a valid due."))
        if (!isUuid(requestId)) return Result.failure(IllegalArgumentException("Invalid idempotency request ID."))
        val amount = parsePositiveMoney(amountRaw)
            ?: return Result.failure(IllegalArgumentException("Enter a positive amount up to ₹9,99,999.99 with at most 2 decimals."))
        if (maxOutstanding != null && amount > maxOutstanding + 0.0001) {
            return Result.failure(IllegalArgumentException("Amount exceeds outstanding balance (${formatInr(maxOutstanding, includePaise = true)})."))
        }
        val parsedDate = parseIsoDate(paymentDate)
            ?: return Result.failure(IllegalArgumentException("Use YYYY-MM-DD for payment date."))
        val today = parseIsoDate(todayIso) ?: LocalDate.now(IST_ZONE)
        if (parsedDate.isAfter(today)) {
            return Result.failure(IllegalArgumentException("Choose today or an earlier date."))
        }
        if (mode != "UPI" && mode != "cash") {
            return Result.failure(IllegalArgumentException("Choose UPI or cash."))
        }
        val upiRef = upiReferenceRaw.trim().ifEmpty { null }
        if (upiRef != null && upiRef.length > 150) {
            return Result.failure(IllegalArgumentException("UPI reference must be 150 characters or fewer."))
        }
        if (mode == "cash" && upiRef != null) {
            return Result.failure(IllegalArgumentException("Cash payments cannot have a UPI reference."))
        }
        return Result.success(
            RecordPaymentRpc(
                dueId = dueId.trim(),
                amount = amount,
                paymentDate = parsedDate.format(DATE_FORMAT),
                mode = mode,
                requestId = requestId.trim(),
                upiReference = upiRef,
            ),
        )
    }

    fun validateVoidReason(reason: String): String? {
        val trimmed = reason.trim()
        if (trimmed.length !in 3..500) return "Provide a reason of 3–500 characters."
        return null
    }

    fun validateNotice(
        title: String,
        body: String,
        pinned: Boolean,
        isPublic: Boolean,
        privacyConfirmed: Boolean,
    ): Result<NoticeUpsertPayload> {
        val t = title.trim()
        val b = body.trim()
        if (t.isEmpty() || t.length > 150) return Result.failure(IllegalArgumentException("Title must be 1–150 characters."))
        if (b.isEmpty() || b.length > 10000) return Result.failure(IllegalArgumentException("Notice text must be 1–10,000 characters."))
        if (isPublic && !privacyConfirmed) {
            return Result.failure(IllegalArgumentException("Acknowledge the privacy warning before publishing publicly."))
        }
        return Result.success(NoticeUpsertPayload(title = t, body = b, pinned = pinned, isPublic = isPublic))
    }

    fun validateSettings(
        pgName: String,
        billingCycle: String,
        dueDayRaw: String,
        prorateMidMonth: Boolean,
        transferBehavior: String,
        enforceAdminMfa: Boolean,
        storeFullIdNumbers: Boolean,
        showRoomAvailability: Boolean,
    ): Result<SettingsUpdatePayload> {
        val name = pgName.trim()
        if (name.isEmpty() || name.length > 120) return Result.failure(IllegalArgumentException("PG name must be 1–120 characters."))
        if (billingCycle !in listOf("calendar_month", "move_in_anniversary")) {
            return Result.failure(IllegalArgumentException("Choose a valid billing cycle."))
        }
        val dueDay = dueDayRaw.trim().toIntOrNull()
        if (dueDay == null || dueDay !in 1..28) {
            return Result.failure(IllegalArgumentException("Due day must be between 1 and 28."))
        }
        if (transferBehavior !in listOf("next_due_month", "transfer_date")) {
            return Result.failure(IllegalArgumentException("Choose a valid transfer rent behavior."))
        }
        return Result.success(
            SettingsUpdatePayload(
                pgName = name,
                billingCycle = billingCycle,
                dueDay = dueDay,
                prorateMidMonth = prorateMidMonth,
                transferRentBehavior = transferBehavior,
                enforceAdminMfa = enforceAdminMfa,
                storeFullIdNumbers = storeFullIdNumbers,
                showRoomAvailability = showRoomAvailability,
            ),
        )
    }
}
