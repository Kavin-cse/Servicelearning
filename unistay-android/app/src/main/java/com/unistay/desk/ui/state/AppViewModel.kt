package com.unistay.desk.ui.state

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.unistay.desk.UniStayApp
import com.unistay.desk.data.auth.AuthException
import com.unistay.desk.data.config.ServerConfig
import com.unistay.desk.data.config.UrlPolicy
import com.unistay.desk.data.config.UrlValidationResult
import com.unistay.desk.data.model.*
import com.unistay.desk.data.supabase.DashboardBundle
import com.unistay.desk.data.supabase.ReceiptDetailBundle
import com.unistay.desk.data.supabase.RoomBundle
import com.unistay.desk.data.supabase.StayDetailBundle
import com.unistay.desk.ui.navigation.DeskRoute
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class AppStage { BOOTING, SIGN_IN, MFA_CHALLENGE, WORKSPACE }

data class AppUiState(
    val stage: AppStage = AppStage.BOOTING,
    val config: ServerConfig = ServerConfig(),
    val userEmail: String = "",
    val profile: StaffAccessContext? = null,
    val mfaFactors: List<MfaFactor> = emptyList(),
    val enrollment: MfaEnrollResponse? = null,
    val activeRoute: DeskRoute = DeskRoute.DESK,
    val busy: Boolean = false,
    val feedbackMessage: String? = null,
    val feedbackIsError: Boolean = false,
    val authError: String? = null,

    // Data slices for all 12 screens
    val dashboard: DashboardBundle? = null,
    val residents: List<ResidentDirectoryRow> = emptyList(),
    val residentSearch: String = "",
    val residentHistory: Pair<List<TenancyRow>, List<BedAllocationRow>>? = null,
    val roomBundle: RoomBundle? = null,
    val tenancies: List<TenancyRow> = emptyList(),
    val vacateRequests: List<VacateRequestRow> = emptyList(),
    val stayDetail: StayDetailBundle? = null,
    val billingMonth: String = Validation.currentMonthIST(),
    val billingFloor: Int? = null,
    val billingStatus: String = "all",
    val rentDirectory: List<RentDirectoryRow> = emptyList(),
    val duePayments: Pair<List<PaymentRow>, Map<String, PaymentVoidRow>> = emptyList<PaymentRow>() to emptyMap(),
    val receiptDetail: ReceiptDetailBundle? = null,
    val notices: List<NoticeRow> = emptyList(),
    val noticeAuthors: Map<String, String> = emptyMap(),
    val reportMonth: String = Validation.currentMonthIST(),
    val monthlyReport: MonthlyReport? = null,
    val rulesVersions: List<RulesVersionRow> = emptyList(),
    val rulesAcceptances: List<RulesAcceptanceRow> = emptyList(),
    val staffProfiles: List<StaffProfileRow> = emptyList(),
    val settings: SettingsRow = SettingsRow(),
    val rentRates: List<RentRate> = emptyList(),
)

class AppViewModel(private val app: UniStayApp) : ViewModel() {

    private val _uiState = MutableStateFlow(AppUiState())
    val uiState: StateFlow<AppUiState> = _uiState.asStateFlow()

    init {
        bootstrap()
    }

    private fun bootstrap() {
        viewModelScope.launch {
            val config = app.configStore.load()
            val session = app.sessionStore.load()
            if (!config.isConfigured || session == null) {
                if (session != null) app.sessionStore.clear()
                _uiState.update { it.copy(stage = AppStage.SIGN_IN, config = config) }
                return@launch
            }
            _uiState.update { it.copy(config = config, userEmail = session.user?.email.orEmpty()) }
            verifyAccessAndRoute()
        }
    }

    fun clearFeedback() {
        _uiState.update { it.copy(feedbackMessage = null, feedbackIsError = false) }
    }

    fun saveServerConfig(supabaseUrl: String, publishableKey: String, webAppUrl: String): Boolean {
        val sb = UrlPolicy.validateOrigin(supabaseUrl, "Supabase URL")
        if (sb is UrlValidationResult.Invalid) {
            _uiState.update { it.copy(authError = sb.message, feedbackMessage = sb.message, feedbackIsError = true) }
            return false
        }
        val keyErr = UrlPolicy.validatePublishableKey(publishableKey)
        if (keyErr != null) {
            _uiState.update { it.copy(authError = keyErr, feedbackMessage = keyErr, feedbackIsError = true) }
            return false
        }
        val web = UrlPolicy.validateOptionalOrigin(webAppUrl, "Web app URL")
        if (web is UrlValidationResult.Invalid) {
            _uiState.update { it.copy(authError = web.message, feedbackMessage = web.message, feedbackIsError = true) }
            return false
        }
        val next = ServerConfig(
            supabaseUrl = (sb as UrlValidationResult.Valid).normalizedUrl,
            publishableKey = publishableKey.trim(),
            webAppUrl = (web as UrlValidationResult.Valid).normalizedUrl,
        )
        app.configStore.save(next)
        _uiState.update {
            it.copy(
                config = next,
                authError = null,
                feedbackMessage = "Server configuration saved.",
                feedbackIsError = false,
            )
        }
        return true
    }

    fun signIn(
        supabaseUrl: String,
        publishableKey: String,
        webAppUrl: String,
        email: String,
        password: String,
    ) {
        if (!saveServerConfig(supabaseUrl, publishableKey, webAppUrl)) return
        val trimmedEmail = email.trim().lowercase()
        if (trimmedEmail.isEmpty() || !trimmedEmail.contains("@") || password.isEmpty()) {
            _uiState.update { it.copy(authError = "Enter a valid email and password.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(busy = true, authError = null, feedbackMessage = null) }
            try {
                val config = app.configStore.load()
                val session = app.authClient.signInWithPassword(config, trimmedEmail, password)
                app.sessionStore.save(session)
                _uiState.update { it.copy(userEmail = session.user?.email ?: trimmedEmail) }
                verifyAccessAndRoute()
            } catch (e: AuthException) {
                _uiState.update { it.copy(busy = false, authError = e.message ?: "Sign-in failed.") }
            } catch (e: Exception) {
                _uiState.update { it.copy(busy = false, authError = e.message ?: "Sign-in failed.") }
            }
        }
    }

    private suspend fun verifyAccessAndRoute() {
        try {
            val access = app.repository.fetchStaffAccessContext()
            if (access == null || !access.enabled) {
                wipeSession("This account does not have active staff access. Contact the owner.")
                return
            }
            val config = app.configStore.load()
            val session = app.sessionStore.load()
            val user = if (session != null) {
                runCatching { app.authClient.getUser(config, session.accessToken) }.getOrNull()
            } else {
                null
            }
            val factors = user?.factors.orEmpty()
            val email = user?.email ?: _uiState.value.userEmail
            if (access.needsMfaChallenge) {
                _uiState.update {
                    it.copy(
                        stage = AppStage.MFA_CHALLENGE,
                        profile = access,
                        mfaFactors = factors,
                        userEmail = email,
                        busy = false,
                        authError = null,
                    )
                }
            } else {
                _uiState.update {
                    it.copy(
                        stage = AppStage.WORKSPACE,
                        profile = access,
                        mfaFactors = factors,
                        userEmail = email,
                        busy = false,
                        authError = null,
                    )
                }
                refreshCurrentRoute()
            }
        } catch (e: Exception) {
            wipeSession(e.message ?: "Unable to verify staff access.")
        }
    }

    fun verifyMfaCode(factorId: String, code: String) {
        if (!Validation.TOTP_REGEX.matches(code.trim())) {
            _uiState.update { it.copy(authError = "Enter the 6-digit authenticator code.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(busy = true, authError = null, feedbackMessage = null) }
            try {
                val config = app.configStore.load()
                val session = app.sessionStore.load() ?: throw AuthException("Sign in again.")
                val upgraded = app.authClient.challengeAndVerifyTotp(config, session.accessToken, factorId, code)
                app.sessionStore.save(upgraded)
                _uiState.update { it.copy(enrollment = null) }
                verifyAccessAndRoute()
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        busy = false,
                        authError = e.message ?: "Code verification failed.",
                        feedbackMessage = e.message ?: "Code verification failed.",
                        feedbackIsError = true,
                    )
                }
            }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            val config = app.configStore.load()
            val session = app.sessionStore.load()
            if (config.isConfigured && session != null) {
                app.authClient.signOut(config, session.accessToken)
            }
            wipeSession(null)
        }
    }

    fun handleForcedSignOut(reason: String) {
        app.sessionStore.clear()
        _uiState.update {
            AppUiState(
                stage = AppStage.SIGN_IN,
                config = app.configStore.load(),
                authError = reason,
            )
        }
    }

    private fun wipeSession(message: String?) {
        app.sessionStore.clear()
        _uiState.update {
            AppUiState(
                stage = AppStage.SIGN_IN,
                config = app.configStore.load(),
                authError = message,
            )
        }
    }

    fun navigateTo(route: DeskRoute) {
        _uiState.update { it.copy(activeRoute = route, feedbackMessage = null, feedbackIsError = false) }
        refreshRoute(route)
    }

    fun refreshCurrentRoute() = refreshRoute(_uiState.value.activeRoute)

    private fun refreshRoute(route: DeskRoute) {
        when (route) {
            DeskRoute.DESK -> loadDashboard()
            DeskRoute.RESIDENTS -> loadResidents(_uiState.value.residentSearch)
            DeskRoute.ROOMS -> loadRooms()
            DeskRoute.TENANCIES -> loadTenancyWorkspace()
            DeskRoute.VACATE -> loadVacateWorkspace()
            DeskRoute.RENT -> loadRentDirectory()
            DeskRoute.NOTICES -> loadNotices()
            DeskRoute.REPORTS -> loadMonthlyReport(_uiState.value.reportMonth)
            DeskRoute.RULES -> loadRulesWorkspace()
            DeskRoute.STAFF -> loadStaffProfiles()
            DeskRoute.SETTINGS -> loadSettings()
            DeskRoute.ACCOUNT -> loadAccount()
        }
    }

    private inline fun runTask(crossinline block: suspend () -> String?) {
        viewModelScope.launch {
            _uiState.update { it.copy(busy = true, feedbackMessage = null, feedbackIsError = false) }
            try {
                val success = block()
                _uiState.update {
                    it.copy(
                        busy = false,
                        feedbackMessage = success,
                        feedbackIsError = false,
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        busy = false,
                        feedbackMessage = e.message ?: "Operation failed.",
                        feedbackIsError = true,
                    )
                }
            }
        }
    }

    // 1. Dashboard
    fun loadDashboard() = runTask {
        val data = app.repository.loadDashboard()
        _uiState.update { it.copy(dashboard = data) }
        null
    }

    // 2. Residents
    fun updateResidentSearch(value: String) {
        _uiState.update { it.copy(residentSearch = value) }
    }

    fun loadResidents(search: String = _uiState.value.residentSearch) = runTask {
        val list = app.repository.loadResidents(search)
        _uiState.update { it.copy(residents = list, residentSearch = search) }
        null
    }

    fun loadResidentHistory(residentId: String) = runTask {
        val history = app.repository.loadResidentHistory(residentId)
        _uiState.update { it.copy(residentHistory = history) }
        null
    }

    fun saveResident(existingId: String?, payload: ResidentUpsertPayload, onDone: () -> Unit) = runTask {
        if (existingId == null) {
            app.repository.createResident(payload)
        } else {
            app.repository.updateResident(existingId, payload)
        }
        val list = app.repository.loadResidents(_uiState.value.residentSearch)
        _uiState.update { it.copy(residents = list) }
        onDone()
        if (existingId == null) "Resident created." else "Resident updated."
    }

    // 3. Rooms & Beds
    fun loadRooms() = runTask {
        val bundle = app.repository.loadRooms()
        _uiState.update { it.copy(roomBundle = bundle) }
        null
    }

    fun configureBeds(roomId: Int, beds: List<BedConfigItem>, onDone: () -> Unit) = runTask {
        val err = Validation.validateRoomBeds(roomId, beds)
        if (err != null) throw IllegalArgumentException(err)
        app.repository.configureBeds(roomId, beds.map { BedConfigItem(it.label.trim(), it.cupboardNumber.trim()) })
        val bundle = app.repository.loadRooms()
        _uiState.update { it.copy(roomBundle = bundle) }
        onDone()
        "Bed configuration saved for room $roomId."
    }

    // 4. Tenancies
    fun loadTenancyWorkspace() = runTask {
        val residents = app.repository.loadResidents("")
        val rooms = app.repository.loadRooms()
        val tenancies = app.repository.loadTenancies()
        _uiState.update { it.copy(residents = residents, roomBundle = rooms, tenancies = tenancies) }
        null
    }

    fun startTenancy(residentId: String, bedId: String, moveInDate: String, overrideRaw: String, onDone: () -> Unit) = runTask {
        val override = if (overrideRaw.isBlank()) {
            null
        } else {
            Validation.parsePositiveMoney(overrideRaw)
                ?: throw IllegalArgumentException("Rent override must be positive with up to 2 decimals.")
        }
        app.repository.startTenancy(residentId, bedId, moveInDate.trim(), override)
        val residents = app.repository.loadResidents("")
        val rooms = app.repository.loadRooms()
        val tenancies = app.repository.loadTenancies()
        _uiState.update { it.copy(residents = residents, roomBundle = rooms, tenancies = tenancies) }
        onDone()
        "Bed allocated. The tenancy is active."
    }

    fun transferBed(tenancyId: String, bedId: String, date: String, onDone: () -> Unit) = runTask {
        app.repository.transferBed(tenancyId, bedId, date.trim())
        val residents = app.repository.loadResidents("")
        val rooms = app.repository.loadRooms()
        _uiState.update { it.copy(residents = residents, roomBundle = rooms) }
        onDone()
        "Bed transfer completed."
    }

    // 5. Vacate Pipeline & Stay Details
    fun loadVacateWorkspace() = runTask {
        val residents = app.repository.loadResidents("")
        val notices = app.repository.loadVacateRequests()
        val tenancies = app.repository.loadTenancies()
        _uiState.update { it.copy(residents = residents, vacateRequests = notices, tenancies = tenancies) }
        null
    }

    fun recordVacateNotice(tenancyId: String, intendedDate: String) = runTask {
        app.repository.recordVacateNotice(tenancyId, intendedDate.trim())
        _uiState.update {
            it.copy(
                vacateRequests = app.repository.loadVacateRequests(),
                residents = app.repository.loadResidents(""),
            )
        }
        "Notice recorded. The bed remains occupied until checkout."
    }

    fun cancelVacateNotice(tenancyId: String) = runTask {
        app.repository.cancelVacateNotice(tenancyId)
        _uiState.update {
            it.copy(
                vacateRequests = app.repository.loadVacateRequests(),
                residents = app.repository.loadResidents(""),
            )
        }
        "Notice cancelled."
    }

    fun completeMoveOut(tenancyId: String, checkoutDate: String) = runTask {
        app.repository.completeMoveOut(tenancyId, checkoutDate.trim())
        _uiState.update {
            it.copy(
                vacateRequests = app.repository.loadVacateRequests(),
                residents = app.repository.loadResidents(""),
                tenancies = app.repository.loadTenancies(),
            )
        }
        "Checkout completed. The bed is now vacant; deposit settlement is separate."
    }

    fun loadStayDetail(tenancyId: String) = runTask {
        val detail = app.repository.loadStayDetail(tenancyId)
        _uiState.update { it.copy(stayDetail = detail) }
        null
    }

    fun recordDeposit(tenancyId: String, amountRaw: String, receivedOn: String) = runTask {
        val amt = Validation.parseNonNegativeMoney(amountRaw)
            ?: throw IllegalArgumentException("Enter a valid deposit amount (0–9,99,999.99).")
        app.repository.recordDeposit(tenancyId, amt, receivedOn.trim())
        _uiState.update { it.copy(stayDetail = app.repository.loadStayDetail(tenancyId)) }
        "Deposit recorded."
    }

    fun addDeduction(tenancyId: String, depositId: String, amountRaw: String, reason: String) = runTask {
        val amt = Validation.parsePositiveMoney(amountRaw)
            ?: throw IllegalArgumentException("Enter a positive deduction amount.")
        val err = Validation.validateVoidReason(reason)
        if (err != null) throw IllegalArgumentException(err)
        app.repository.addDepositDeduction(depositId, amt, reason.trim())
        _uiState.update { it.copy(stayDetail = app.repository.loadStayDetail(tenancyId)) }
        "Deduction recorded."
    }

    fun removeDeduction(tenancyId: String, deductionId: String) = runTask {
        app.repository.removeDepositDeduction(deductionId)
        _uiState.update { it.copy(stayDetail = app.repository.loadStayDetail(tenancyId)) }
        "Deduction removed."
    }

    fun settleDeposit(tenancyId: String, depositId: String, settledOn: String) = runTask {
        app.repository.settleDeposit(depositId, settledOn.trim())
        _uiState.update { it.copy(stayDetail = app.repository.loadStayDetail(tenancyId)) }
        "Deposit settled. Deductions are now frozen."
    }

    fun saveChecklist(
        tenancyId: String,
        kind: String,
        notes: String,
        items: List<ChecklistPayloadItem>,
        complete: Boolean,
    ) = runTask {
        app.repository.saveChecklist(tenancyId, kind, notes, items, complete)
        _uiState.update { it.copy(stayDetail = app.repository.loadStayDetail(tenancyId)) }
        "Checklist saved."
    }

    // 6. Billing & Voids
    fun setBillingFilters(month: String, floor: Int?, status: String) {
        _uiState.update { it.copy(billingMonth = month, billingFloor = floor, billingStatus = status) }
        if (Validation.isValidMonth(month)) loadRentDirectory()
    }

    fun loadRentDirectory() = runTask {
        val s = _uiState.value
        if (!Validation.isValidMonth(s.billingMonth)) throw IllegalArgumentException("Use YYYY-MM for billing month.")
        val rows = app.repository.loadRentDirectory(s.billingMonth, s.billingFloor, s.billingStatus)
        _uiState.update { it.copy(rentDirectory = rows) }
        null
    }

    fun generateDues(month: String) = runTask {
        if (!Validation.isValidMonth(month)) throw IllegalArgumentException("Use YYYY-MM for billing month.")
        val count = app.repository.generateDues(month)
        val rows = app.repository.loadRentDirectory(_uiState.value.billingMonth, _uiState.value.billingFloor, _uiState.value.billingStatus)
        _uiState.update { it.copy(rentDirectory = rows) }
        "$count dues generated. Existing dues were preserved."
    }

    fun loadPaymentsForDue(dueId: String) = runTask {
        val bundle = app.repository.loadPaymentsForDue(dueId)
        _uiState.update { it.copy(duePayments = bundle) }
        null
    }

    fun recordPayment(payload: RecordPaymentRpc, onSuccess: (PaymentRow) -> Unit) = runTask {
        val payment = app.repository.recordPayment(payload)
        val rows = app.repository.loadRentDirectory(_uiState.value.billingMonth, _uiState.value.billingFloor, _uiState.value.billingStatus)
        val payments = app.repository.loadPaymentsForDue(payload.dueId)
        _uiState.update {
            it.copy(
                rentDirectory = rows,
                duePayments = payments,
                receiptDetail = ReceiptDetailBundle(payment, null),
            )
        }
        onSuccess(payment)
        "Payment recorded · Receipt ${payment.receiptNumber}"
    }

    fun loadReceipt(paymentId: String) = runTask {
        val bundle = app.repository.loadReceiptDetail(paymentId)
        _uiState.update { it.copy(receiptDetail = bundle) }
        null
    }

    fun voidPayment(paymentId: String, dueId: String, reason: String) = runTask {
        val err = Validation.validateVoidReason(reason)
        if (err != null) throw IllegalArgumentException(err)
        app.repository.voidPayment(paymentId, reason)
        val rows = app.repository.loadRentDirectory(_uiState.value.billingMonth, _uiState.value.billingFloor, _uiState.value.billingStatus)
        val payments = app.repository.loadPaymentsForDue(dueId)
        val receipt = app.repository.loadReceiptDetail(paymentId)
        _uiState.update { it.copy(rentDirectory = rows, duePayments = payments, receiptDetail = receipt) }
        "Payment voided. Its receipt number remains reserved."
    }

    // 7. Notices
    fun loadNotices() = runTask {
        val (list, authors) = app.repository.loadNotices()
        _uiState.update { it.copy(notices = list, noticeAuthors = authors) }
        null
    }

    fun saveNotice(id: String?, payload: NoticeUpsertPayload, onDone: () -> Unit) = runTask {
        app.repository.saveNotice(id, payload)
        val (list, authors) = app.repository.loadNotices()
        _uiState.update { it.copy(notices = list, noticeAuthors = authors) }
        onDone()
        "Notice saved."
    }

    fun deleteNotice(id: String) = runTask {
        app.repository.deleteNotice(id)
        val (list, authors) = app.repository.loadNotices()
        _uiState.update { it.copy(notices = list, noticeAuthors = authors) }
        "Notice removed."
    }

    // 8. Financial Reports
    fun loadMonthlyReport(month: String) = runTask {
        if (!Validation.isValidMonth(month)) throw IllegalArgumentException("Use YYYY-MM for report month.")
        val report = app.repository.loadMonthlyReport(month)
        _uiState.update { it.copy(reportMonth = month, monthlyReport = report) }
        null
    }

    // 9. Rules
    fun loadRulesWorkspace() = runTask {
        val (versions, acceptances) = app.repository.loadRules()
        val residents = app.repository.loadResidents("")
        _uiState.update { it.copy(rulesVersions = versions, rulesAcceptances = acceptances, residents = residents) }
        null
    }

    fun publishRules(version: String, content: String, effectiveOn: String, onDone: () -> Unit) = runTask {
        if (version.trim().isEmpty() || version.trim().length > 30) throw IllegalArgumentException("Version must be 1–30 characters.")
        if (content.trim().isEmpty() || content.trim().length > 30000) throw IllegalArgumentException("Rules text must be 1–30,000 characters.")
        if (Validation.parseIsoDate(effectiveOn) == null) throw IllegalArgumentException("Use YYYY-MM-DD for effective date.")
        app.repository.publishRules(version, content, effectiveOn)
        val (versions, acceptances) = app.repository.loadRules()
        _uiState.update { it.copy(rulesVersions = versions, rulesAcceptances = acceptances) }
        onDone()
        "Rules version published. Published versions cannot be edited."
    }

    fun acceptRules(tenancyId: String, rulesVersionId: String, acceptedOn: String, onDone: () -> Unit) = runTask {
        app.repository.acceptRules(tenancyId, rulesVersionId, acceptedOn.trim())
        val (versions, acceptances) = app.repository.loadRules()
        _uiState.update { it.copy(rulesVersions = versions, rulesAcceptances = acceptances) }
        if (_uiState.value.stayDetail?.tenancy?.id == tenancyId) {
            _uiState.update { it.copy(stayDetail = app.repository.loadStayDetail(tenancyId)) }
        }
        onDone()
        "Rules acceptance recorded on the resident's behalf."
    }

    // 10. Staff Management
    fun loadStaffProfiles() = runTask {
        val profiles = app.repository.loadStaffProfiles()
        _uiState.update { it.copy(staffProfiles = profiles) }
        null
    }

    fun toggleStaffEnabled(target: StaffProfileRow, nextEnabled: Boolean) = runTask {
        val me = _uiState.value.profile
        val enabledCount = _uiState.value.staffProfiles.count { it.enabled }
        if (me?.userId == target.userId && !nextEnabled) {
            throw IllegalArgumentException("You cannot disable your own active account.")
        }
        if (target.enabled && !nextEnabled && enabledCount <= 1) {
            throw IllegalArgumentException("Cannot disable the last enabled staff account.")
        }
        app.repository.setWardenEnabled(target.userId, nextEnabled)
        val profiles = app.repository.loadStaffProfiles()
        _uiState.update { it.copy(staffProfiles = profiles) }
        if (nextEnabled) "Staff access enabled." else "Staff database access disabled immediately."
    }

    // 11. Settings & Rent Rates
    fun loadSettings() = runTask {
        val (settings, rates) = app.repository.loadSettings()
        _uiState.update { it.copy(settings = settings, rentRates = rates) }
        null
    }

    fun saveSettings(payload: SettingsUpdatePayload) = runTask {
        app.repository.updateSettings(payload)
        val (settings, rates) = app.repository.loadSettings()
        _uiState.update { it.copy(settings = settings, rentRates = rates) }
        "Settings saved. Issued dues remain unchanged."
    }

    fun saveRentRate(sharingRaw: String, amountRaw: String) = runTask {
        val sharing = sharingRaw.trim().toIntOrNull()
        if (sharing == null || sharing !in 1..12) throw IllegalArgumentException("Sharing type must be 1–12.")
        val amt = Validation.parsePositiveMoney(amountRaw)
            ?: throw IllegalArgumentException("Enter a positive rent with up to two decimals.")
        app.repository.upsertRentRate(sharing, amt)
        val (settings, rates) = app.repository.loadSettings()
        _uiState.update { it.copy(settings = settings, rentRates = rates) }
        "Room rate saved for $sharing-sharing."
    }

    // 12. Account / MFA / Password
    fun loadAccount() = runTask {
        val config = app.configStore.load()
        val session = app.sessionStore.load() ?: throw AuthException("Sign in required.")
        val user = app.authClient.getUser(config, session.accessToken)
        val access = app.repository.fetchStaffAccessContext()
        val (settings, _) = app.repository.loadSettings()
        _uiState.update {
            it.copy(
                userEmail = user.email ?: it.userEmail,
                mfaFactors = user.factors,
                profile = access ?: it.profile,
                settings = settings,
            )
        }
        null
    }

    fun startTotpEnrollment() = runTask {
        val config = app.configStore.load()
        val session = app.sessionStore.load() ?: throw AuthException("Sign in required.")
        val user = app.authClient.getUser(config, session.accessToken)
        user.factors.filter { it.factorType == "totp" && it.status == "unverified" }.forEach { factor ->
            runCatching { app.authClient.unenrollFactor(config, session.accessToken, factor.id) }
        }
        val enroll = app.authClient.enrollTotp(config, session.accessToken, "UniStay Desk Android")
        _uiState.update { it.copy(enrollment = enroll) }
        "Authenticator setup started. Add the secret key in your authenticator app and enter the 6-digit code."
    }

    fun removeTotpFactor(factorId: String) = runTask {
        val profile = _uiState.value.profile
        if (profile?.aal != "aal2") throw IllegalArgumentException("Verify your authenticator before removing it.")
        if (_uiState.value.settings.enforceAdminMfa) {
            throw IllegalArgumentException("Turn off MFA enforcement in Settings before removing the authenticator.")
        }
        val config = app.configStore.load()
        val session = app.sessionStore.load() ?: throw AuthException("Sign in required.")
        app.authClient.unenrollFactor(config, session.accessToken, factorId)
        val refreshed = app.authClient.refreshSession(config, session.refreshToken)
        app.sessionStore.save(refreshed)
        val user = app.authClient.getUser(config, refreshed.accessToken)
        val access = app.repository.fetchStaffAccessContext()
        _uiState.update { it.copy(mfaFactors = user.factors, profile = access ?: it.profile, enrollment = null) }
        "Authenticator removed."
    }

    fun changePassword(current: String, next: String, confirm: String, onDone: () -> Unit) = runTask {
        if (current.isEmpty()) throw IllegalArgumentException("Enter your current password.")
        val policyErr = Validation.validatePassword(next)
        if (policyErr != null) throw IllegalArgumentException(policyErr)
        if (next != confirm) throw IllegalArgumentException("New passwords must match.")
        val config = app.configStore.load()
        val session = app.sessionStore.load() ?: throw AuthException("Sign in required.")
        val email = _uiState.value.userEmail
        if (email.isBlank()) throw IllegalArgumentException("Account email unavailable. Sign in again.")
        app.authClient.changePassword(config, session.accessToken, email, current, next)
        onDone()
        "Password updated."
    }

    class Factory(private val app: UniStayApp) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = AppViewModel(app) as T
    }
}
