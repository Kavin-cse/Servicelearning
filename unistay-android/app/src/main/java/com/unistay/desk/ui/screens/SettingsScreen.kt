package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.MessageBanner
import com.unistay.desk.ui.components.SectionCard
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular

@Composable
fun SettingsScreen(state: AppUiState, vm: AppViewModel) {
    val s = state.settings
    var pgName by remember(s) { mutableStateOf(s.pgName) }
    var billingCycle by remember(s) { mutableStateOf(s.billingCycle) }
    var dueDay by remember(s) { mutableStateOf(s.dueDay.toString()) }
    var prorate by remember(s) { mutableStateOf(s.prorateMidMonth) }
    var transferBehavior by remember(s) { mutableStateOf(s.transferRentBehavior) }
    var showRoomAvailability by remember(s) { mutableStateOf(s.showRoomAvailability) }
    var enforceMfa by remember(s) { mutableStateOf(s.enforceAdminMfa) }
    var localError by remember { mutableStateOf<String?>(null) }

    var rateSharing by remember { mutableStateOf("2") }
    var rateAmount by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            SectionCard(title = "Property & Billing Rules", subtitle = "Issued dues remain unchanged when settings update.") {
                localError?.let { MessageBanner(it, isError = true) }

                OutlinedTextField(pgName, { pgName = it }, label = { Text("PG Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    dueDay, { dueDay = it },
                    label = { Text("Due day of month (1–28)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                )

                Text("Billing cycle", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = billingCycle == "calendar_month",
                        onClick = { billingCycle = "calendar_month" },
                        label = { Text("Calendar month") },
                    )
                    FilterChip(
                        selected = billingCycle == "move_in_anniversary",
                        onClick = { billingCycle = "move_in_anniversary" },
                        label = { Text("Move-in anniversary") },
                    )
                }

                Text("Transfer rent behavior", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = transferBehavior == "next_due_month",
                        onClick = { transferBehavior = "next_due_month" },
                        label = { Text("Next due month") },
                    )
                    FilterChip(
                        selected = transferBehavior == "transfer_date",
                        onClick = { transferBehavior = "transfer_date" },
                        label = { Text("Transfer date") },
                    )
                }

                ToggleRow("Prorate mid-month stays (in arrears)", prorate) { prorate = it }
                ToggleRow("Show room-level public availability", showRoomAvailability) { showRoomAvailability = it }
                ToggleRow("Enforce staff MFA (requires AAL2)", enforceMfa) { enforceMfa = it }

                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Icon(Icons.Rounded.Lock, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                "Full ID storage: ${if (s.storeFullIdNumbers) "Enabled on server" else "Disabled (last 4 only)"}",
                                style = MaterialTheme.typography.labelLarge,
                            )
                            Text(
                                "Read-only on Android. Changing store_full_id_numbers requires verifying the server-only ID_ENCRYPTION_KEY in the web portal.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }

                Button(
                    onClick = {
                        val res = Validation.validateSettings(
                            pgName = pgName,
                            billingCycle = billingCycle,
                            dueDayRaw = dueDay,
                            prorateMidMonth = prorate,
                            transferBehavior = transferBehavior,
                            enforceAdminMfa = enforceMfa,
                            storeFullIdNumbers = s.storeFullIdNumbers, // preserve server-controlled flag
                            showRoomAvailability = showRoomAvailability,
                        )
                        res.onSuccess {
                            localError = null
                            vm.saveSettings(it)
                        }.onFailure { localError = it.message }
                    },
                    enabled = !state.busy,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
                ) {
                    Icon(Icons.Rounded.Save, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Save settings")
                }
            }
        }

        item {
            SectionCard(title = "Monthly Rent Rates", subtitle = "Applies to new tenancies and future transfers.") {
                if (state.rentRates.isEmpty()) {
                    Text("No rates configured yet.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    state.rentRates.forEach { rate ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("${rate.sharingType}-sharing room", style = MaterialTheme.typography.bodyLarge)
                            Text(
                                Validation.formatInr(rate.monthlyAmount, true),
                                style = MaterialTheme.typography.titleMedium.tabular(),
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        rateSharing, { rateSharing = it },
                        label = { Text("Sharing (1–12)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true, modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        rateAmount, { rateAmount = it },
                        label = { Text("Monthly INR") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true, modifier = Modifier.weight(1f),
                    )
                }
                OutlinedButton(
                    onClick = { vm.saveRentRate(rateSharing, rateAmount) },
                    enabled = !state.busy,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Save sharing rate") }
            }
        }
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(end = 12.dp))
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
