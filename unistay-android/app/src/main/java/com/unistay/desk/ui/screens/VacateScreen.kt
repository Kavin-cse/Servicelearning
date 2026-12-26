package com.unistay.desk.ui.screens

import android.content.Intent
import android.net.Uri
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.ChecklistPayloadItem
import com.unistay.desk.data.model.ResidentDirectoryRow
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VacateScreen(state: AppUiState, vm: AppViewModel) {
    val activeResidents = state.residents.filter { it.tenancyId != null }
    val residentByTenancy = state.residents.mapNotNull { r -> r.tenancyId?.let { it to r } }.toMap()
    val openNotices = state.vacateRequests.filter { it.status == "open" }

    var showRecordNotice by remember { mutableStateOf(false) }
    var checkoutTarget by remember { mutableStateOf<ResidentDirectoryRow?>(null) }
    var stayDetailTenancyId by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = { showRecordNotice = true },
                    enabled = activeResidents.isNotEmpty(),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Rounded.EventBusy, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Record Notice")
                }
            }
        }

        item {
            Text("Open Vacate Notices (${openNotices.size})", style = MaterialTheme.typography.titleMedium)
        }

        if (openNotices.isEmpty()) {
            item {
                SectionCard {
                    Text(
                        "No open move-out notices.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        } else {
            items(openNotices, key = { it.id }) { req ->
                val resident = residentByTenancy[req.tenancyId]
                SectionCard(
                    title = resident?.name ?: "Tenancy ${req.tenancyId.take(8)}…",
                    subtitle = "Notice: ${Validation.formatDateLabel(req.noticeDate)} · Intended exit: ${Validation.formatDateLabel(req.intendedMoveOutDate)}",
                    trailing = { StatusPill("Open", PillTone.WARNING) },
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { vm.cancelVacateNotice(req.tenancyId) },
                            enabled = !state.busy,
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) { Text("Cancel notice") }
                        if (resident != null) {
                            Button(
                                onClick = { checkoutTarget = resident },
                                enabled = !state.busy,
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) { Text("Move out") }
                        }
                    }
                    TextButton(onClick = {
                        stayDetailTenancyId = req.tenancyId
                        vm.loadStayDetail(req.tenancyId)
                    }) {
                        Text("Deposit, Checklist & Rules →")
                    }
                }
            }
        }

        item {
            Text("Active Stays — Checkout & Settlements", style = MaterialTheme.typography.titleMedium)
        }

        items(activeResidents, key = { "stay-${it.id}" }) { resident ->
            val tid = resident.tenancyId ?: return@items
            SectionCard(
                title = resident.name,
                subtitle = "Room ${resident.roomId ?: "—"} / Bed ${resident.bedLabel ?: "—"} · Since ${Validation.formatDateLabel(resident.moveInDate)}",
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton(
                        onClick = {
                            stayDetailTenancyId = tid
                            vm.loadStayDetail(tid)
                        },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) { Text("Deposit & Checklist") }
                    OutlinedButton(
                        onClick = { checkoutTarget = resident },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) { Text("Confirm Move-out") }
                }
            }
        }
    }

    if (showRecordNotice) {
        val eligible = activeResidents.filter { r -> openNotices.none { it.tenancyId == r.tenancyId } }
        var selectedTid by remember { mutableStateOf(eligible.firstOrNull()?.tenancyId.orEmpty()) }
        var intended by remember { mutableStateOf(Validation.todayIST()) }
        var expanded by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showRecordNotice = false },
            title = { Text("Record Vacate Notice") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (eligible.isEmpty()) {
                        Text("All active stays already have an open vacate notice.")
                    } else {
                        ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
                            val label = eligible.find { it.tenancyId == selectedTid }?.name.orEmpty()
                            OutlinedTextField(
                                value = label,
                                onValueChange = {},
                                readOnly = true,
                                label = { Text("Resident") },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
                                modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
                            )
                            ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                                eligible.forEach { res ->
                                    DropdownMenuItem(
                                        text = { Text("${res.name} (Room ${res.roomId ?: "—"})") },
                                        onClick = {
                                            selectedTid = res.tenancyId.orEmpty()
                                            expanded = false
                                        },
                                    )
                                }
                            }
                        }
                        OutlinedTextField(
                            value = intended,
                            onValueChange = { intended = it },
                            label = { Text("Intended move-out date (YYYY-MM-DD)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.recordVacateNotice(selectedTid, intended)
                        showRecordNotice = false
                    },
                    enabled = !state.busy && selectedTid.isNotBlank(),
                ) { Text("Record") }
            },
            dismissButton = { TextButton(onClick = { showRecordNotice = false }) { Text("Cancel") } },
        )
    }

    if (checkoutTarget != null) {
        val target = checkoutTarget!!
        val tid = target.tenancyId ?: return
        var date by remember { mutableStateOf(Validation.todayIST()) }
        var confirmed by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { checkoutTarget = null },
            title = { Text("Confirm Move-Out") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Resident: ${target.name}", style = MaterialTheme.typography.labelLarge)
                    OutlinedTextField(
                        value = date,
                        onValueChange = { date = it },
                        label = { Text("Checkout date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    ConfirmCheckboxRow(
                        checked = confirmed,
                        onCheckedChange = { confirmed = it },
                        label = "Resident has physically moved out. Bed becomes vacant; deposit settlement is separate.",
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.completeMoveOut(tid, date)
                        checkoutTarget = null
                    },
                    enabled = !state.busy && confirmed,
                ) { Text("Complete move-out") }
            },
            dismissButton = { TextButton(onClick = { checkoutTarget = null }) { Text("Cancel") } },
        )
    }

    if (stayDetailTenancyId != null) {
        StaySettlementSheet(
            tenancyId = stayDetailTenancyId!!,
            state = state,
            vm = vm,
            onDismiss = { stayDetailTenancyId = null },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StaySettlementSheet(
    tenancyId: String,
    state: AppUiState,
    vm: AppViewModel,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val detail = state.stayDetail?.takeIf { it.tenancy.id == tenancyId }
    var depAmount by remember { mutableStateOf("") }
    var depDate by remember { mutableStateOf(Validation.todayIST()) }
    var dedAmount by remember { mutableStateOf("") }
    var dedReason by remember { mutableStateOf("") }
    var settleDate by remember { mutableStateOf(Validation.todayIST()) }
    var settleConfirmed by remember { mutableStateOf(false) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Stay Settlement & Checklist", style = MaterialTheme.typography.headlineMedium)

            if (detail == null) {
                LoadingStateView("Loading stay details…")
            } else {
                // Security deposit
                val deposit = detail.deposit
                SectionCard(title = "Security Deposit") {
                    if (deposit == null) {
                        OutlinedTextField(
                            depAmount, { depAmount = it },
                            label = { Text("Deposit amount received (INR)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true, modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(depDate, { depDate = it }, label = { Text("Received date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Button(
                            onClick = { vm.recordDeposit(tenancyId, depAmount, depDate) },
                            enabled = !state.busy,
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) { Text("Record deposit") }
                    } else {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Received: ${Validation.formatInr(deposit.amountReceived, true)}", style = MaterialTheme.typography.labelLarge.tabular())
                            StatusPill(deposit.status.replaceFirstChar(Char::titlecase), if (deposit.status == "settled") PillTone.SUCCESS else PillTone.WARNING)
                        }
                        Text("Deductions: ${Validation.formatInr(deposit.deductions, true)}", style = MaterialTheme.typography.bodyMedium.tabular())
                        Text("Refundable: ${Validation.formatInr(deposit.refundAmount, true)}", style = MaterialTheme.typography.titleMedium.tabular())

                        detail.deductions.forEach { x ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${x.reason} · ${Validation.formatInr(x.amount, true)}", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                if (deposit.status == "held") {
                                    TextButton(onClick = { vm.removeDeduction(tenancyId, x.id) }) { Text("Remove") }
                                }
                            }
                        }

                        if (deposit.status == "held") {
                            OutlinedTextField(
                                dedAmount, { dedAmount = it },
                                label = { Text("Deduction amount (INR)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                singleLine = true, modifier = Modifier.fillMaxWidth(),
                            )
                            OutlinedTextField(dedReason, { dedReason = it }, label = { Text("Reason (3–500 chars)") }, modifier = Modifier.fillMaxWidth())
                            OutlinedButton(
                                onClick = {
                                    vm.addDeduction(tenancyId, deposit.id, dedAmount, dedReason)
                                    dedAmount = ""
                                    dedReason = ""
                                },
                                enabled = !state.busy,
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            ) { Text("Add deduction") }

                            if (detail.tenancy.moveOutDate != null) {
                                OutlinedTextField(settleDate, { settleDate = it }, label = { Text("Settlement date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                ConfirmCheckboxRow(
                                    checked = settleConfirmed,
                                    onCheckedChange = { settleConfirmed = it },
                                    label = "I have paid the refund and verified deductions.",
                                )
                                Button(
                                    onClick = { vm.settleDeposit(tenancyId, deposit.id, settleDate) },
                                    enabled = !state.busy && settleConfirmed,
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                ) { Text("Settle deposit") }
                            } else {
                                Text(
                                    "Complete move-out before settling the deposit.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }

                // Quick move-out checklist editor
                val moveOut = detail.checklists.find { it.kind == "move_out" }
                var notes by remember(moveOut) { mutableStateOf(moveOut?.notes.orEmpty()) }
                var complete by remember(moveOut) { mutableStateOf(moveOut?.completedAt != null) }
                val conditions = remember(moveOut, detail.checklistItems) {
                    mutableStateMapOf<String, String>().apply {
                        Validation.CHECKLIST_LABELS.forEach { label ->
                            val row = detail.checklistItems.find { it.checklistId == moveOut?.id && it.item == label }
                            put(label, row?.condition ?: "good")
                        }
                    }
                }
                SectionCard(
                    title = "Move-Out Checklist",
                    subtitle = moveOut?.completedAt?.let { "Completed ${Validation.formatDateLabel(it)}" } ?: "Save 4 required condition items",
                ) {
                    Validation.CHECKLIST_LABELS.forEach { label ->
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(label, style = MaterialTheme.typography.labelLarge)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Validation.CHECKLIST_CONDITIONS.forEach { cond ->
                                    FilterChip(
                                        selected = conditions[label] == cond,
                                        onClick = { conditions[label] = cond },
                                        label = { Text(cond.replace("_", " ").take(6)) },
                                    )
                                }
                            }
                        }
                    }
                    OutlinedTextField(notes, { notes = it }, label = { Text("Checklist notes") }, modifier = Modifier.fillMaxWidth())
                    ConfirmCheckboxRow(complete, { complete = it }, "Mark checklist completed")
                    Button(
                        onClick = {
                            val items = Validation.CHECKLIST_LABELS.map {
                                ChecklistPayloadItem(item = it, condition = conditions[it] ?: "good", notes = "")
                            }
                            vm.saveChecklist(tenancyId, "move_out", notes, items, complete)
                        },
                        enabled = !state.busy,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) { Text("Save checklist") }

                    val webUrl = state.config.webAppUrl
                    if (webUrl.isNotBlank()) {
                        OutlinedButton(
                            onClick = {
                                val intent = Intent(Intent.ACTION_VIEW, Uri.parse("$webUrl/stays/$tenancyId"))
                                context.startActivity(intent)
                            },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) {
                            Icon(Icons.Rounded.OpenInBrowser, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Open web stay page for photos (${detail.checklistPhotos.size})")
                        }
                    } else {
                        Text(
                            "Checklist photo upload/viewing requires the configured Next.js web app URL (EXIF stripping & 60s signed URLs are server-only).",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
