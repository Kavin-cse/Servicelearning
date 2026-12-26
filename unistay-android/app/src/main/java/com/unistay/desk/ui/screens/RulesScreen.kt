package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Gavel
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.RulesVersionRow
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RulesScreen(state: AppUiState, vm: AppViewModel) {
    var showPublish by remember { mutableStateOf(false) }
    var acceptVersion by remember { mutableStateOf<RulesVersionRow?>(null) }
    val activeResidents = state.residents.filter { it.tenancyId != null }

    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 88.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                SectionCard(
                    title = "Immutable House Rules",
                    subtitle = "Published versions and resident acceptances cannot be edited or deleted in PostgreSQL.",
                ) {
                    Text(
                        "${state.rulesVersions.size} published version(s) · ${state.rulesAcceptances.size} acceptance(s) recorded",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            if (state.rulesVersions.isEmpty() && !state.busy) {
                item {
                    EmptyStateView(
                        title = "No rules published yet",
                        description = "Publish Version 1.0 to start tracking resident acknowledgements.",
                        icon = Icons.Rounded.Gavel,
                        actionLabel = "Publish version",
                        onAction = { showPublish = true },
                    )
                }
            } else {
                items(state.rulesVersions, key = { it.id }) { rule ->
                    val acceptedCount = state.rulesAcceptances.count { it.rulesVersionId == rule.id }
                    SectionCard(
                        title = "Version ${rule.version}",
                        subtitle = "Effective ${Validation.formatDateLabel(rule.effectiveOn)} · $acceptedCount acceptance(s)",
                        trailing = { StatusPill("Immutable", PillTone.NEUTRAL) },
                    ) {
                        Text(rule.content, style = MaterialTheme.typography.bodyMedium)
                        OutlinedButton(
                            onClick = { acceptVersion = rule },
                            enabled = activeResidents.isNotEmpty(),
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) {
                            Icon(Icons.Rounded.CheckCircle, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Record resident acceptance")
                        }
                    }
                }
            }
        }

        FloatingActionButton(
            onClick = { showPublish = true },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(16.dp),
        ) {
            Icon(Icons.Rounded.Add, contentDescription = "Publish rules version")
        }
    }

    if (showPublish) {
        var version by remember { mutableStateOf("") }
        var effectiveOn by remember { mutableStateOf(Validation.todayIST()) }
        var content by remember { mutableStateOf("") }

        ModalBottomSheet(onDismissRequest = { showPublish = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("Publish House Rules", style = MaterialTheme.typography.headlineMedium)
                Text(
                    "Once published, rules versions are immutable. Create a new version to update guidelines.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(version, { version = it }, label = { Text("Version label (e.g. 1.0)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(effectiveOn, { effectiveOn = it }, label = { Text("Effective date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(content, { content = it }, label = { Text("Rules document text") }, minLines = 6, modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        vm.publishRules(version, content, effectiveOn) { showPublish = false }
                    },
                    enabled = !state.busy && version.isNotBlank() && content.isNotBlank(),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
                ) { Text("Publish immutable version") }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (acceptVersion != null) {
        val rule = acceptVersion!!
        var selectedTid by remember { mutableStateOf(activeResidents.firstOrNull()?.tenancyId.orEmpty()) }
        var acceptedOn by remember { mutableStateOf(Validation.todayIST()) }
        var confirmed by remember { mutableStateOf(false) }
        var expanded by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { acceptVersion = null },
            title = { Text("Accept Version ${rule.version}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
                        val label = activeResidents.find { it.tenancyId == selectedTid }?.name.orEmpty()
                        OutlinedTextField(
                            value = label,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Resident") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
                            modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
                        )
                        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                            activeResidents.forEach { res ->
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
                        acceptedOn, { acceptedOn = it },
                        label = { Text("Accepted date (YYYY-MM-DD)") },
                        singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )
                    ConfirmCheckboxRow(
                        checked = confirmed,
                        onCheckedChange = { confirmed = it },
                        label = "The resident accepted this version on the selected date.",
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.acceptRules(selectedTid, rule.id, acceptedOn) { acceptVersion = null }
                    },
                    enabled = !state.busy && selectedTid.isNotBlank() && confirmed,
                ) { Text("Record acceptance") }
            },
            dismissButton = { TextButton(onClick = { acceptVersion = null }) { Text("Cancel") } },
        )
    }
}
