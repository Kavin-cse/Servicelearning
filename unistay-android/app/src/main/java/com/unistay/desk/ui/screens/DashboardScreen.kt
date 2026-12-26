package com.unistay.desk.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.navigation.DeskRoute
import com.unistay.desk.ui.navigation.RoleNavigation
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@Composable
fun DashboardScreen(state: AppUiState, vm: AppViewModel) {
    val dash = state.dashboard
    val role = state.profile?.role.orEmpty()

    if (dash == null && state.busy) {
        LoadingStateView("Loading workspace metrics…")
        return
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    "Welcome back, ${state.profile?.displayName.orEmpty()}",
                    style = MaterialTheme.typography.headlineMedium,
                )
                Text(
                    "Unistay Boys PG · ${Validation.formatDateLabel(Validation.todayIST())}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (dash == null) {
            item {
                EmptyStateView(
                    title = "Metrics unavailable",
                    description = "Tap refresh to fetch live occupancy, dues, and notice counts from Supabase.",
                    icon = Icons.Rounded.CloudOff,
                    actionLabel = "Retry",
                    onAction = { vm.loadDashboard() },
                )
            }
        } else {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiCard(
                            label = "Beds Configured",
                            value = "${dash.bedsConfigured}",
                            caption = "${dash.activeResidentsCount} active residents",
                            icon = Icons.Rounded.Bed,
                            tone = PillTone.NEUTRAL,
                            modifier = Modifier.weight(1f),
                            onClick = { vm.navigateTo(DeskRoute.ROOMS) },
                        )
                        KpiCard(
                            label = "Occupied",
                            value = "${dash.bedsOccupied}",
                            caption = "${dash.bedsOnNotice} on notice",
                            icon = Icons.Rounded.Groups,
                            tone = PillTone.SUCCESS,
                            modifier = Modifier.weight(1f),
                            onClick = { vm.navigateTo(DeskRoute.TENANCIES) },
                        )
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiCard(
                            label = "Vacant Beds",
                            value = "${dash.bedsVacant}",
                            caption = "Ready to allocate",
                            icon = Icons.Rounded.MeetingRoom,
                            tone = if (dash.bedsVacant > 0) PillTone.SUCCESS else PillTone.NEUTRAL,
                            modifier = Modifier.weight(1f),
                            onClick = { vm.navigateTo(DeskRoute.ROOMS) },
                        )
                        KpiCard(
                            label = "Open Dues",
                            value = Validation.formatInr(dash.pendingDuesAmount),
                            caption = "${dash.pendingDuesCount} open · ${dash.overdueDuesCount} overdue",
                            icon = Icons.Rounded.CurrencyRupee,
                            tone = if (dash.overdueDuesCount > 0) PillTone.DANGER else PillTone.WARNING,
                            modifier = Modifier.weight(1f),
                            onClick = { vm.navigateTo(DeskRoute.RENT) },
                        )
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiCard(
                            label = "Active Notices",
                            value = "${dash.activeNoticesCount}",
                            caption = "PG & public board",
                            icon = Icons.Rounded.Campaign,
                            tone = PillTone.NEUTRAL,
                            modifier = Modifier.weight(1f),
                            onClick = { vm.navigateTo(DeskRoute.NOTICES) },
                        )
                        KpiCard(
                            label = "Open Vacates",
                            value = "${dash.openVacateCount}",
                            caption = "Pending checkout",
                            icon = Icons.Rounded.EventBusy,
                            tone = if (dash.openVacateCount > 0) PillTone.WARNING else PillTone.NEUTRAL,
                            modifier = Modifier.weight(1f),
                            onClick = { vm.navigateTo(DeskRoute.VACATE) },
                        )
                    }
                }
            }

            item {
                SectionCard(title = "Quick Actions") {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        AssistChip(
                            onClick = { vm.navigateTo(DeskRoute.RESIDENTS) },
                            label = { Text(RoleNavigation.labelFor(DeskRoute.RESIDENTS, role)) },
                            leadingIcon = { Icon(Icons.Rounded.PersonAdd, null, Modifier.size(18.dp)) },
                        )
                        AssistChip(
                            onClick = { vm.navigateTo(DeskRoute.TENANCIES) },
                            label = { Text("Allocate / Transfer") },
                            leadingIcon = { Icon(Icons.Rounded.SwapHoriz, null, Modifier.size(18.dp)) },
                        )
                        AssistChip(
                            onClick = { vm.navigateTo(DeskRoute.RENT) },
                            label = { Text("Record Payment") },
                            leadingIcon = { Icon(Icons.Rounded.CurrencyRupee, null, Modifier.size(18.dp)) },
                        )
                        AssistChip(
                            onClick = { vm.navigateTo(DeskRoute.REPORTS) },
                            label = { Text(RoleNavigation.labelFor(DeskRoute.REPORTS, role)) },
                            leadingIcon = { Icon(Icons.Rounded.BarChart, null, Modifier.size(18.dp)) },
                        )
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Recent Notices", style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = { vm.navigateTo(DeskRoute.NOTICES) }) {
                        Text("View all")
                    }
                }
            }

            if (dash.recentNotices.isEmpty()) {
                item {
                    SectionCard {
                        Text(
                            "No notices published yet.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            } else {
                items(dash.recentNotices, key = { it.id }) { notice ->
                    SectionCard(
                        title = notice.title,
                        trailing = {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (notice.pinned) StatusPill("Pinned", PillTone.WARNING)
                                if (notice.isPublic) StatusPill("Public", PillTone.SUCCESS)
                            }
                        },
                    ) {
                        Text(
                            notice.body,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                        )
                    }
                }
            }
        }
    }
}
