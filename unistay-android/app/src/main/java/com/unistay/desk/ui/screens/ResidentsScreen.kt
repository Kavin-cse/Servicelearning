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
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.ResidentDirectoryRow
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResidentsScreen(state: AppUiState, vm: AppViewModel) {
    var statusFilter by remember { mutableStateOf("all") }
    var editingResident by remember { mutableStateOf<ResidentDirectoryRow?>(null) }
    var showForm by remember { mutableStateOf(false) }
    var detailResident by remember { mutableStateOf<ResidentDirectoryRow?>(null) }

    val filtered = state.residents.filter {
        statusFilter == "all" || it.status == statusFilter
    }

    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 88.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                OutlinedTextField(
                    value = state.residentSearch,
                    onValueChange = { vm.updateResidentSearch(it) },
                    label = { Text("Search name, phone, or ID last 4") },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                    trailingIcon = {
                        IconButton(onClick = { vm.loadResidents(state.residentSearch) }) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = "Run search")
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf("all" to "All", "active" to "Active", "on_notice" to "On Notice", "moved_out" to "Moved Out").forEach { (key, label) ->
                        FilterChip(
                            selected = statusFilter == key,
                            onClick = { statusFilter = key },
                            label = { Text(label) },
                        )
                    }
                }
            }

            if (filtered.isEmpty() && !state.busy) {
                item {
                    EmptyStateView(
                        title = "No residents found",
                        description = "Create a resident profile or adjust the search and status filter.",
                        icon = Icons.Rounded.Groups,
                        actionLabel = "Add resident",
                        onAction = {
                            editingResident = null
                            showForm = true
                        },
                    )
                }
            } else {
                items(filtered, key = { it.id }) { row ->
                    val tone = when (row.status) {
                        "active" -> PillTone.SUCCESS
                        "on_notice" -> PillTone.WARNING
                        else -> PillTone.NEUTRAL
                    }
                    SectionCard(
                        modifier = Modifier.clickable {
                            detailResident = row
                            vm.loadResidentHistory(row.id)
                        },
                        title = row.name,
                        subtitle = row.phone,
                        trailing = {
                            StatusPill(row.status.replace("_", " ").replaceFirstChar(Char::titlecase), tone)
                        },
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = if (row.roomId != null && row.bedLabel != null) {
                                    "Room ${row.roomId} · Bed ${row.bedLabel} · Cup ${row.cupboardNumber.orEmpty()}"
                                } else {
                                    "Unassigned"
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                "${row.idType.replace("_", " ").uppercase()} ••••${row.idLastFour}",
                                style = MaterialTheme.typography.labelSmall.tabular(),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }

        FloatingActionButton(
            onClick = {
                editingResident = null
                showForm = true
            },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(16.dp),
        ) {
            Icon(Icons.Rounded.PersonAdd, contentDescription = "Add resident")
        }
    }

    if (detailResident != null) {
        val resident = detailResident!!
        ModalBottomSheet(onDismissRequest = { detailResident = null }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(resident.name, style = MaterialTheme.typography.headlineMedium)
                        Text(resident.phone, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    OutlinedButton(onClick = {
                        editingResident = resident
                        detailResident = null
                        showForm = true
                    }) {
                        Icon(Icons.Rounded.Edit, null, Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Edit")
                    }
                }

                SectionCard(title = "Details & ID Summary") {
                    Text("Guardian: ${resident.guardianName} (${resident.guardianPhone})", style = MaterialTheme.typography.bodyMedium)
                    Text("College / Work: ${resident.collegeOrWorkplace ?: "—"}", style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "ID: ${resident.idType.replace("_", " ").uppercase()} · Last 4: ${resident.idLastFour}",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Text(
                        "Full ID numbers stay encrypted on the web server only (requires ID_ENCRYPTION_KEY).",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                SectionCard(title = "Tenancy & Allocation History") {
                    val history = state.residentHistory
                    if (history == null) {
                        Text("Loading history…", style = MaterialTheme.typography.bodyMedium)
                    } else if (history.first.isEmpty()) {
                        Text("No stays recorded yet.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        history.first.forEach { stay ->
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    "${Validation.formatDateLabel(stay.moveInDate)} → ${stay.moveOutDate?.let(Validation::formatDateLabel) ?: "Current"}",
                                    style = MaterialTheme.typography.labelLarge,
                                )
                                stay.rentOverride?.let {
                                    Text("Rent override: ${Validation.formatInr(it)}", style = MaterialTheme.typography.bodyMedium)
                                }
                                history.second.filter { it.tenancyId == stay.id }.forEach { alloc ->
                                    Text(
                                        "• Bed ${alloc.bedId.take(8)}… (${Validation.formatDateLabel(alloc.startsOn)} → ${alloc.endsOn?.let(Validation::formatDateLabel) ?: "Open"})",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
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

    if (showForm) {
        ResidentFormSheet(
            existing = editingResident,
            busy = state.busy,
            onDismiss = { showForm = false },
            onSave = { payload ->
                vm.saveResident(editingResident?.id, payload) { showForm = false }
            },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ResidentFormSheet(
    existing: ResidentDirectoryRow?,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (com.unistay.desk.data.model.ResidentUpsertPayload) -> Unit,
) {
    var name by remember(existing) { mutableStateOf(existing?.name.orEmpty()) }
    var phone by remember(existing) { mutableStateOf(existing?.phone.orEmpty()) }
    var guardianName by remember(existing) { mutableStateOf(existing?.guardianName.orEmpty()) }
    var guardianPhone by remember(existing) { mutableStateOf(existing?.guardianPhone.orEmpty()) }
    var workplace by remember(existing) { mutableStateOf(existing?.collegeOrWorkplace.orEmpty()) }
    var idType by remember(existing) { mutableStateOf(existing?.idType ?: "aadhaar") }
    var idLastFour by remember(existing) { mutableStateOf(existing?.idLastFour.orEmpty()) }
    var localError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                if (existing == null) "Add Resident" else "Edit Resident",
                style = MaterialTheme.typography.headlineMedium,
            )
            localError?.let { MessageBanner(it, isError = true) }

            OutlinedTextField(name, { name = it }, label = { Text("Full name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(
                phone, { phone = it }, label = { Text("Phone (10–15 digits)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true, modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(guardianName, { guardianName = it }, label = { Text("Guardian name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(
                guardianPhone, { guardianPhone = it }, label = { Text("Guardian phone") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true, modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(workplace, { workplace = it }, label = { Text("College or workplace (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())

            Text("ID Type", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Validation.ID_TYPES.forEach { t ->
                    FilterChip(
                        selected = idType == t,
                        onClick = { idType = t },
                        label = { Text(t.replace("_", " ").replaceFirstChar(Char::titlecase)) },
                    )
                }
            }

            OutlinedTextField(
                idLastFour,
                { if (it.length <= 4) idLastFour = it.uppercase() },
                label = { Text("ID last 4 characters only") },
                supportingText = { Text("Never enter full Aadhaar/Passport numbers here.") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Button(
                onClick = {
                    val result = Validation.validateResident(name, phone, guardianName, guardianPhone, workplace, idType, idLastFour)
                    result.onSuccess {
                        localError = null
                        onSave(it)
                    }.onFailure { localError = it.message }
                },
                enabled = !busy,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            ) {
                Text(if (existing == null) "Create resident" else "Save changes")
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
