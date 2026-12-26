package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TenanciesScreen(state: AppUiState, vm: AppViewModel) {
    val activeResidents = state.residents.filter { it.tenancyId != null }
    val unassignedResidents = state.residents.filter { it.tenancyId == null }
    val vacantBeds = state.roomBundle?.beds?.filter { it.status == "vacant" }.orEmpty()

    var showStartDialog by remember { mutableStateOf(false) }
    var transferTarget by remember { mutableStateOf<com.unistay.desk.data.model.ResidentDirectoryRow?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = { showStartDialog = true },
                    enabled = unassignedResidents.isNotEmpty() && vacantBeds.isNotEmpty(),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Rounded.Add, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Start Tenancy")
                }
            }
            if (unassignedResidents.isEmpty() || vacantBeds.isEmpty()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    "Need at least one unassigned resident and one vacant configured bed to start a new tenancy.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (activeResidents.isEmpty() && !state.busy) {
            item {
                EmptyStateView(
                    title = "No active occupancies",
                    description = "Allocate a resident to a configured vacant bed to begin tracking stays.",
                    icon = Icons.Rounded.SwapHoriz,
                )
            }
        } else {
            items(activeResidents, key = { it.id }) { row ->
                SectionCard(
                    title = row.name,
                    subtitle = "Room ${row.roomId ?: "—"} · Bed ${row.bedLabel ?: "—"} · Move-in ${Validation.formatDateLabel(row.moveInDate)}",
                    trailing = {
                        StatusPill(
                            if (row.status == "on_notice") "On Notice" else "Active",
                            if (row.status == "on_notice") PillTone.WARNING else PillTone.SUCCESS,
                        )
                    },
                ) {
                    row.rentOverride?.let {
                        Text(
                            "Fixed override: ${Validation.formatInr(it)}/mo",
                            style = MaterialTheme.typography.bodyMedium.tabular(),
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                    OutlinedButton(
                        onClick = { transferTarget = row },
                        enabled = vacantBeds.isNotEmpty(),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.SwapHoriz, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Transfer bed")
                    }
                }
            }
        }
    }

    if (showStartDialog) {
        var selectedResident by remember { mutableStateOf(unassignedResidents.firstOrNull()?.id.orEmpty()) }
        var selectedBed by remember { mutableStateOf(vacantBeds.firstOrNull()?.id.orEmpty()) }
        var moveIn by remember { mutableStateOf(Validation.todayIST()) }
        var overrideRaw by remember { mutableStateOf("") }
        var residentExpanded by remember { mutableStateOf(false) }
        var bedExpanded by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showStartDialog = false },
            title = { Text("Start Tenancy") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    ExposedDropdownMenuBox(expanded = residentExpanded, onExpandedChange = { residentExpanded = it }) {
                        val currentLabel = unassignedResidents.find { it.id == selectedResident }?.name.orEmpty()
                        OutlinedTextField(
                            value = currentLabel,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Resident") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(residentExpanded) },
                            modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
                        )
                        ExposedDropdownMenu(expanded = residentExpanded, onDismissRequest = { residentExpanded = false }) {
                            unassignedResidents.forEach { res ->
                                DropdownMenuItem(
                                    text = { Text("${res.name} (${res.phone})") },
                                    onClick = {
                                        selectedResident = res.id
                                        residentExpanded = false
                                    },
                                )
                            }
                        }
                    }

                    ExposedDropdownMenuBox(expanded = bedExpanded, onExpandedChange = { bedExpanded = it }) {
                        val bedLabel = vacantBeds.find { it.id == selectedBed }?.let { "Room ${it.roomId} · Bed ${it.label}" }.orEmpty()
                        OutlinedTextField(
                            value = bedLabel,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Vacant bed") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(bedExpanded) },
                            modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
                        )
                        ExposedDropdownMenu(expanded = bedExpanded, onDismissRequest = { bedExpanded = false }) {
                            vacantBeds.forEach { b ->
                                DropdownMenuItem(
                                    text = { Text("Room ${b.roomId} · Bed ${b.label} (Cup ${b.cupboardNumber})") },
                                    onClick = {
                                        selectedBed = b.id
                                        bedExpanded = false
                                    },
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = moveIn,
                        onValueChange = { moveIn = it },
                        label = { Text("Move-in date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = overrideRaw,
                        onValueChange = { overrideRaw = it },
                        label = { Text("Optional rent override (INR)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.startTenancy(selectedResident, selectedBed, moveIn, overrideRaw) {
                            showStartDialog = false
                        }
                    },
                    enabled = !state.busy && selectedResident.isNotBlank() && selectedBed.isNotBlank(),
                ) { Text("Allocate") }
            },
            dismissButton = {
                TextButton(onClick = { showStartDialog = false }) { Text("Cancel") }
            },
        )
    }

    if (transferTarget != null) {
        val target = transferTarget!!
        val tid = target.tenancyId ?: return
        var selectedBed by remember { mutableStateOf(vacantBeds.firstOrNull()?.id.orEmpty()) }
        var date by remember { mutableStateOf(Validation.todayIST()) }
        var bedExpanded by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { transferTarget = null },
            title = { Text("Transfer ${target.name}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Current: Room ${target.roomId ?: "—"} / Bed ${target.bedLabel ?: "—"}",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    ExposedDropdownMenuBox(expanded = bedExpanded, onExpandedChange = { bedExpanded = it }) {
                        val bedLabel = vacantBeds.find { it.id == selectedBed }?.let { "Room ${it.roomId} · Bed ${it.label}" }.orEmpty()
                        OutlinedTextField(
                            value = bedLabel,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Destination bed") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(bedExpanded) },
                            modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
                        )
                        ExposedDropdownMenu(expanded = bedExpanded, onDismissRequest = { bedExpanded = false }) {
                            vacantBeds.forEach { b ->
                                DropdownMenuItem(
                                    text = { Text("Room ${b.roomId} · Bed ${b.label}") },
                                    onClick = {
                                        selectedBed = b.id
                                        bedExpanded = false
                                    },
                                )
                            }
                        }
                    }
                    OutlinedTextField(
                        value = date,
                        onValueChange = { date = it },
                        label = { Text("Transfer date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.transferBed(tid, selectedBed, date) { transferTarget = null }
                    },
                    enabled = !state.busy && selectedBed.isNotBlank(),
                ) { Text("Transfer") }
            },
            dismissButton = {
                TextButton(onClick = { transferTarget = null }) { Text("Cancel") }
            },
        )
    }
}
