package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.unistay.desk.ui.components.MessageBanner
import com.unistay.desk.ui.components.PillTone
import com.unistay.desk.ui.components.SectionCard
import com.unistay.desk.ui.components.StatusPill
import com.unistay.desk.ui.navigation.RoleNavigation
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@Composable
fun MfaChallengeScreen(
    state: AppUiState,
    vm: AppViewModel,
) {
    val verifiedFactors = state.mfaFactors.filter { it.factorType == "totp" && it.status == "verified" }
    var selectedFactorId by remember(verifiedFactors, state.enrollment) {
        mutableStateOf(state.enrollment?.id ?: verifiedFactors.firstOrNull()?.id.orEmpty())
    }
    var code by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                Icons.Rounded.Security,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(36.dp),
            )
            Column {
                Text("Two-Step Verification", style = MaterialTheme.typography.headlineMedium)
                Text(
                    "${state.profile?.displayName.orEmpty()} · ${RoleNavigation.roleBadge(state.profile?.role.orEmpty())}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        StatusPill("AAL2 Required", PillTone.WARNING)

        if (!state.authError.isNullOrBlank()) {
            MessageBanner(state.authError, isError = true)
        } else if (!state.feedbackMessage.isNullOrBlank()) {
            MessageBanner(state.feedbackMessage, isError = state.feedbackIsError)
        }

        if (verifiedFactors.isEmpty() && state.enrollment == null) {
            SectionCard(
                title = "Enroll Authenticator App",
                subtitle = "MFA is enforced for your staff account. Set up a TOTP authenticator app to reach AAL2.",
            ) {
                Button(
                    onClick = { vm.startTotpEnrollment() },
                    enabled = !state.busy,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) {
                    Text("Start TOTP setup")
                }
            }
        } else {
            state.enrollment?.let { enroll ->
                SectionCard(
                    title = "Add Secret to Authenticator",
                    subtitle = "Open Google Authenticator, 1Password, or Authy and enter this setup key.",
                ) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = enroll.totp.secret,
                            style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                            modifier = Modifier.padding(14.dp),
                        )
                    }
                    Text(
                        "Account: UniStay Desk (${state.userEmail})",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            SectionCard(
                title = "Enter 6-Digit Code",
                subtitle = "Verify your authenticator code to unlock the workspace.",
            ) {
                if (verifiedFactors.size > 1) {
                    verifiedFactors.forEach { factor ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(
                                selected = selectedFactorId == factor.id,
                                onClick = { selectedFactorId = factor.id },
                            )
                            Text(factor.friendlyName ?: "Authenticator ${factor.id.take(6)}")
                        }
                    }
                }
                OutlinedTextField(
                    value = code,
                    onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) code = it },
                    label = { Text("6-digit TOTP code") },
                    leadingIcon = { Icon(Icons.Rounded.Lock, contentDescription = null) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    onClick = { vm.verifyMfaCode(selectedFactorId, code) },
                    enabled = !state.busy && selectedFactorId.isNotBlank() && code.length == 6,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
                ) {
                    Text("Verify & Continue")
                }
            }
        }

        OutlinedButton(
            onClick = { vm.signOut() },
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) {
            Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Sign out")
        }
    }
}
