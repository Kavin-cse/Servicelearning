package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.unistay.desk.ui.components.PillTone
import com.unistay.desk.ui.components.SectionCard
import com.unistay.desk.ui.components.StatusPill
import com.unistay.desk.ui.navigation.RoleNavigation
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@Composable
fun AccountScreen(state: AppUiState, vm: AppViewModel) {
    val profile = state.profile ?: return
    val verifiedFactors = state.mfaFactors.filter { it.factorType == "totp" && it.status == "verified" }

    var verifyCode by remember { mutableStateOf("") }
    var currentPass by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }
    var confirmPass by remember { mutableStateOf("") }

    var supabaseUrl by remember(state.config.supabaseUrl) { mutableStateOf(state.config.supabaseUrl) }
    var publishableKey by remember(state.config.publishableKey) { mutableStateOf(state.config.publishableKey) }
    var webAppUrl by remember(state.config.webAppUrl) { mutableStateOf(state.config.webAppUrl) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            SectionCard(
                title = profile.displayName,
                subtitle = state.userEmail.ifBlank { "Staff session active" },
                trailing = {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        StatusPill(
                            RoleNavigation.roleBadge(profile.role),
                            if (profile.isOwner) PillTone.SUCCESS else PillTone.WARNING,
                        )
                        StatusPill(profile.aal.uppercase(), if (profile.aal == "aal2") PillTone.SUCCESS else PillTone.NEUTRAL)
                    }
                },
            ) {
                Text(
                    "MFA required: ${if (profile.requiresMfa) "Yes" else "Optional"} · Full Owner/Warden parity enabled.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        // Authenticator / TOTP Management
        item {
            SectionCard(
                title = "Authenticator App (TOTP MFA)",
                subtitle = if (verifiedFactors.isNotEmpty()) "${verifiedFactors.size} verified factor(s) active" else "Not yet enrolled",
            ) {
                if (state.enrollment != null) {
                    val enroll = state.enrollment
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            enroll.totp.secret,
                            style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                    OutlinedTextField(
                        value = verifyCode,
                        onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) verifyCode = it },
                        label = { Text("Enter 6-digit code to activate") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        onClick = { vm.verifyMfaCode(enroll.id, verifyCode) },
                        enabled = !state.busy && verifyCode.length == 6,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) { Text("Verify & Enable MFA") }
                } else if (verifiedFactors.isEmpty()) {
                    Button(
                        onClick = { vm.startTotpEnrollment() },
                        enabled = !state.busy,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.Security, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Enroll TOTP Authenticator")
                    }
                } else {
                    verifiedFactors.forEach { factor ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(factor.friendlyName ?: "Authenticator", style = MaterialTheme.typography.labelLarge)
                                Text("Verified · ID ${factor.id.take(8)}…", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            TextButton(
                                onClick = { vm.removeTotpFactor(factor.id) },
                                enabled = !state.busy,
                                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                            ) { Text("Remove") }
                        }
                    }
                    if (state.settings.enforceAdminMfa) {
                        Text(
                            "Disable MFA enforcement in Settings before removing your authenticator.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        // Password Change
        item {
            SectionCard(
                title = "Change Password",
                subtitle = "Verifies your current password in an isolated session to preserve AAL2.",
            ) {
                OutlinedTextField(
                    currentPass, { currentPass = it }, label = { Text("Current password") },
                    visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    newPass, { newPass = it }, label = { Text("New password (12+ chars, Aa1!)") },
                    visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    confirmPass, { confirmPass = it }, label = { Text("Confirm new password") },
                    visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    onClick = {
                        vm.changePassword(currentPass, newPass, confirmPass) {
                            currentPass = ""
                            newPass = ""
                            confirmPass = ""
                        }
                    },
                    enabled = !state.busy,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Update password") }
            }
        }

        // Connection Settings
        item {
            SectionCard(title = "Connection Settings", subtitle = "Stored encrypted with Android Keystore AES-256-GCM.") {
                OutlinedTextField(supabaseUrl, { supabaseUrl = it }, label = { Text("Supabase URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(publishableKey, { publishableKey = it }, label = { Text("Publishable / anon key") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(webAppUrl, { webAppUrl = it }, label = { Text("Web app URL (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedButton(
                    onClick = { vm.saveServerConfig(supabaseUrl, publishableKey, webAppUrl) },
                    enabled = !state.busy,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Save connection settings") }
            }
        }

        // Sign Out
        item {
            Button(
                onClick = { vm.signOut() },
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            ) {
                Icon(Icons.AutoMirrored.Rounded.Logout, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Sign out & wipe session")
            }
        }
    }
}
