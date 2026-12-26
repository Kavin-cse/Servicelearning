package com.unistay.desk.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.OpenInBrowser
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.navigation.RoleNavigation
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@Composable
fun StaffScreen(state: AppUiState, vm: AppViewModel) {
    val context = LocalContext.current
    val currentUserId = state.profile?.userId
    val enabledCount = state.staffProfiles.count { it.enabled }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            SectionCard(
                title = "Provisioning New Staff",
                subtitle = "Creating or banning Auth accounts requires the server-only SUPABASE_SERVICE_ROLE_KEY inside the Next.js web portal.",
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                    Icon(Icons.Rounded.Security, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                    Text(
                        "Android never stores service-role keys. Enable/disable toggles below call set_warden_enabled directly to cut or restore database access immediately.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (state.config.webAppUrl.isNotBlank()) {
                    OutlinedButton(
                        onClick = {
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${state.config.webAppUrl}/staff")))
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.OpenInBrowser, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Open web portal to add staff")
                    }
                } else {
                    Text(
                        "Configure Web App URL in Account/Setup to launch /staff from here.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (state.staffProfiles.isEmpty() && !state.busy) {
            item {
                EmptyStateView(
                    title = "No staff profiles returned",
                    description = "Tap refresh to reload staff_profiles.",
                    icon = Icons.Rounded.Badge,
                )
            }
        } else {
            items(state.staffProfiles, key = { it.userId }) { member ->
                val isSelf = member.userId == currentUserId
                val isLastEnabled = member.enabled && enabledCount <= 1
                val canDisable = member.enabled && !isSelf && !isLastEnabled

                SectionCard(
                    title = member.displayName + if (isSelf) " (You)" else "",
                    subtitle = "Added ${Validation.formatDateLabel(member.createdAt)}",
                    trailing = {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StatusPill(
                                RoleNavigation.roleBadge(member.role),
                                if (member.role == "admin") PillTone.SUCCESS else PillTone.WARNING,
                            )
                            StatusPill(
                                if (member.enabled) "Enabled" else "Disabled",
                                if (member.enabled) PillTone.SUCCESS else PillTone.DANGER,
                            )
                        }
                    },
                ) {
                    if (isSelf) {
                        Text("Safety lock: you cannot disable your own active account.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else if (isLastEnabled) {
                        Text("Safety lock: at least one staff account must remain enabled.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Database access", style = MaterialTheme.typography.bodyLarge)
                        Switch(
                            checked = member.enabled,
                            onCheckedChange = { next -> vm.toggleStaffEnabled(member, next) },
                            enabled = !state.busy && if (member.enabled) canDisable else true,
                        )
                    }
                }
            }
        }
    }
}
