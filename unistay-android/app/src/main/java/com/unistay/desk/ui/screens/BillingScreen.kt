package com.unistay.desk.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.PaymentRow
import com.unistay.desk.data.model.RentDirectoryRow
import com.unistay.desk.data.model.Validation
import com.unistay.desk.data.receipt.ReceiptExporter
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BillingScreen(state: AppUiState, vm: AppViewModel) {
    var monthInput by remember(state.billingMonth) { mutableStateOf(state.billingMonth) }
    var selectedDue by remember { mutableStateOf<RentDirectoryRow?>(null) }
    var activeReceiptId by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            SectionCard(title = "Filters & Billing Run") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = monthInput,
                        onValueChange = { monthInput = it },
                        label = { Text("Month (YYYY-MM)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        onClick = { vm.setBillingFilters(monthInput.trim(), state.billingFloor, state.billingStatus) },
                        enabled = !state.busy,
                        modifier = Modifier.heightIn(min = 52.dp),
                    ) { Text("Load") }
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf("all" to "All", "pending" to "Pending", "partial" to "Partial", "overdue" to "Overdue", "paid" to "Paid").forEach { (k, lbl) ->
                        FilterChip(
                            selected = state.billingStatus == k,
                            onClick = { vm.setBillingFilters(state.billingMonth, state.billingFloor, k) },
                            label = { Text(lbl) },
                        )
                    }
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FilterChip(
                        selected = state.billingFloor == null,
                        onClick = { vm.setBillingFilters(state.billingMonth, null, state.billingStatus) },
                        label = { Text("All Floors") },
                    )
                    (1..6).forEach { f ->
                        FilterChip(
                            selected = state.billingFloor == f,
                            onClick = { vm.setBillingFilters(state.billingMonth, f, state.billingStatus) },
                            label = { Text("F$f") },
                        )
                    }
                }
                OutlinedButton(
                    onClick = { vm.generateDues(monthInput.trim()) },
                    enabled = !state.busy && Validation.isValidMonth(monthInput),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Rounded.AutoAwesome, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Generate dues for $monthInput")
                }
            }
        }

        if (state.rentDirectory.isEmpty() && !state.busy) {
            item {
                EmptyStateView(
                    title = "No dues for ${state.billingMonth}",
                    description = "Run 'Generate dues' or change your month/floor/status filters.",
                    icon = Icons.Rounded.CurrencyRupee,
                )
            }
        } else {
            items(state.rentDirectory, key = { it.id }) { due ->
                val tone = when (due.status) {
                    "paid" -> PillTone.SUCCESS
                    "overdue" -> PillTone.DANGER
                    "partial" -> PillTone.WARNING
                    else -> PillTone.NEUTRAL
                }
                SectionCard(
                    modifier = Modifier.clickable {
                        selectedDue = due
                        vm.loadPaymentsForDue(due.id)
                    },
                    title = due.residentName,
                    subtitle = "Room ${due.roomId ?: "—"} / Bed ${due.bedLabel ?: "—"} · Due ${Validation.formatDateLabel(due.dueDate)}",
                    trailing = { StatusPill(due.status.replaceFirstChar(Char::titlecase), tone) },
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column {
                            Text("Billed", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(Validation.formatInr(due.amount, true), style = MaterialTheme.typography.titleMedium.tabular())
                        }
                        Column {
                            Text("Paid", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(Validation.formatInr(due.paidAmount, true), style = MaterialTheme.typography.titleMedium.tabular(), color = MaterialTheme.colorScheme.primary)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("Pending", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(
                                Validation.formatInr(due.pendingAmount, true),
                                style = MaterialTheme.typography.titleMedium.tabular(),
                                color = if (due.pendingAmount > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }
        }
    }

    if (selectedDue != null) {
        val currentDue = state.rentDirectory.find { it.id == selectedDue!!.id } ?: selectedDue!!
        DuePaymentSheet(
            due = currentDue,
            state = state,
            vm = vm,
            onDismiss = { selectedDue = null },
            onOpenReceipt = { paymentId ->
                activeReceiptId = paymentId
                vm.loadReceipt(paymentId)
            },
        )
    }

    if (activeReceiptId != null) {
        ReceiptDetailSheet(
            paymentId = activeReceiptId!!,
            state = state,
            vm = vm,
            onDismiss = { activeReceiptId = null },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DuePaymentSheet(
    due: RentDirectoryRow,
    state: AppUiState,
    vm: AppViewModel,
    onDismiss: () -> Unit,
    onOpenReceipt: (String) -> Unit,
) {
    // Stable idempotency UUID per payment attempt form state
    var requestId by remember(due.id) { mutableStateOf(UUID.randomUUID().toString()) }
    var amount by remember(due.id, due.pendingAmount) { mutableStateOf(if (due.pendingAmount > 0) due.pendingAmount.toString() else "") }
    var paymentDate by remember(due.id) { mutableStateOf(Validation.todayIST()) }
    var mode by remember(due.id) { mutableStateOf("UPI") }
    var upiRef by remember(due.id) { mutableStateOf("") }
    var localError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(due.residentName, style = MaterialTheme.typography.headlineMedium)
            Text(
                "Period: ${due.periodStart} to ${due.periodEnd} · Pending: ${Validation.formatInr(due.pendingAmount, true)}",
                style = MaterialTheme.typography.bodyMedium.tabular(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            if (due.pendingAmount > 0) {
                SectionCard(title = "Record Payment", subtitle = "Idempotency key: ${requestId.take(8)}…") {
                    localError?.let { MessageBanner(it, isError = true) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = mode == "UPI",
                            onClick = { mode = "UPI" },
                            label = { Text("UPI") },
                        )
                        FilterChip(
                            selected = mode == "cash",
                            onClick = {
                                mode = "cash"
                                upiRef = ""
                            },
                            label = { Text("Cash") },
                        )
                    }
                    OutlinedTextField(
                        value = amount,
                        onValueChange = { amount = it },
                        label = { Text("Amount (INR)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = paymentDate,
                        onValueChange = { paymentDate = it },
                        label = { Text("Payment date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (mode == "UPI") {
                        OutlinedTextField(
                            value = upiRef,
                            onValueChange = { upiRef = it },
                            label = { Text("UPI reference (optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Button(
                        onClick = {
                            val result = Validation.validatePayment(
                                dueId = due.id,
                                amountRaw = amount,
                                paymentDate = paymentDate,
                                mode = mode,
                                requestId = requestId,
                                upiReferenceRaw = upiRef,
                                maxOutstanding = due.pendingAmount,
                            )
                            result.onSuccess { rpc ->
                                localError = null
                                vm.recordPayment(rpc) { payment ->
                                    requestId = UUID.randomUUID().toString()
                                    onOpenReceipt(payment.id)
                                }
                            }.onFailure { localError = it.message }
                        },
                        enabled = !state.busy,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
                    ) { Text("Record payment") }
                }
            }

            SectionCard(title = "Payment History") {
                val (payments, voids) = state.duePayments
                if (payments.isEmpty()) {
                    Text("No payments recorded for this due.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    payments.forEach { p ->
                        val v = voids[p.id]
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onOpenReceipt(p.id) }
                                .padding(vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(p.receiptNumber, style = MaterialTheme.typography.labelLarge.tabular())
                                Text(
                                    "${Validation.formatDateLabel(p.paymentDate)} · ${p.mode}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(Validation.formatInr(p.amount, true), style = MaterialTheme.typography.titleMedium.tabular())
                                if (v != null) StatusPill("VOID", PillTone.DANGER)
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReceiptDetailSheet(
    paymentId: String,
    state: AppUiState,
    vm: AppViewModel,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val bundle = state.receiptDetail?.takeIf { it.payment.id == paymentId }
    var voidReason by remember(paymentId) { mutableStateOf("") }
    var voidError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (bundle == null) {
                LoadingStateView("Loading receipt…")
            } else {
                val p: PaymentRow = bundle.payment
                val v = bundle.voidRow
                val snap = p.receiptSnapshot
                fun field(k: String) = snap[k]?.jsonPrimitive?.contentOrNull.orEmpty()

                Text(p.receiptNumber, style = MaterialTheme.typography.headlineMedium.tabular())
                Text(
                    field("pg_name").ifBlank { "Unistay Boys PG" },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                SectionCard {
                    Text(Validation.formatInr(p.amount, true), style = MaterialTheme.typography.headlineLarge.tabular(), color = MaterialTheme.colorScheme.primary)
                    Text("Resident: ${field("resident_name")}", style = MaterialTheme.typography.bodyLarge)
                    Text(
                        "Room / Bed: ${field("room").ifBlank { "—" }} / ${field("bed").ifBlank { "—" }}",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Text("Date: ${Validation.formatDateLabel(p.paymentDate)} · Mode: ${p.mode}", style = MaterialTheme.typography.bodyMedium)
                    if (!p.upiReference.isNullOrBlank()) Text("UPI Ref: ${p.upiReference}", style = MaterialTheme.typography.bodyMedium)
                    Text("Period: ${field("period_start")} to ${field("period_end")} (end exclusive)", style = MaterialTheme.typography.bodyMedium)
                    Text("Recorded by: ${field("staff_name").ifBlank { p.recordedBy }}", style = MaterialTheme.typography.bodyMedium)
                    if (v != null) {
                        MessageBanner("VOID: ${v.reason}", isError = true)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = { ReceiptExporter.sharePdf(context, p, v) },
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        ) {
                            Icon(Icons.Rounded.PictureAsPdf, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Share PDF")
                        }
                        OutlinedButton(
                            onClick = { ReceiptExporter.shareText(context, p, v) },
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        ) {
                            Icon(Icons.Rounded.Share, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Share text")
                        }
                    }
                }

                if (v == null) {
                    SectionCard(
                        title = "Void Payment",
                        subtitle = "Preserves the immutable receipt number and reopens the outstanding due.",
                    ) {
                        voidError?.let { MessageBanner(it, isError = true) }
                        OutlinedTextField(
                            value = voidReason,
                            onValueChange = { voidReason = it },
                            label = { Text("Mandatory reason (3–500 characters)") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = {
                                val err = Validation.validateVoidReason(voidReason)
                                if (err != null) {
                                    voidError = err
                                } else {
                                    voidError = null
                                    vm.voidPayment(p.id, p.dueId, voidReason)
                                }
                            },
                            enabled = !state.busy,
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) { Text("Void payment") }
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
