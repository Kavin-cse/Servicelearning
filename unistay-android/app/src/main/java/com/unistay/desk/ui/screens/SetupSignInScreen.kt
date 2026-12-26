package com.unistay.desk.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.*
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.unistay.desk.ui.components.BrandMark
import com.unistay.desk.ui.components.MessageBanner
import com.unistay.desk.ui.components.SectionCard
import com.unistay.desk.ui.components.StatusPill
import com.unistay.desk.ui.components.PillTone
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@Composable
fun SetupSignInScreen(
    state: AppUiState,
    vm: AppViewModel,
) {
    var supabaseUrl by remember(state.config.supabaseUrl) { mutableStateOf(state.config.supabaseUrl) }
    var publishableKey by remember(state.config.publishableKey) { mutableStateOf(state.config.publishableKey) }
    var webAppUrl by remember(state.config.webAppUrl) { mutableStateOf(state.config.webAppUrl) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var showServerSetup by remember(state.config.isConfigured) { mutableStateOf(!state.config.isConfigured) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        // Brand Hero
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            BrandMark(size = 54.dp)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("UniStay Desk", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Text(
                    "Unistay Boys PG · Kanmanike, Bengaluru",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusPill("Owner & Warden", PillTone.SUCCESS)
            StatusPill("Keystore AES-GCM", PillTone.NEUTRAL)
            StatusPill("HTTPS Enforced", PillTone.NEUTRAL)
        }

        if (!state.authError.isNullOrBlank()) {
            MessageBanner(state.authError, isError = true)
        } else if (!state.feedbackMessage.isNullOrBlank()) {
            MessageBanner(state.feedbackMessage, isError = state.feedbackIsError)
        }

        // Staff Sign-In Card
        SectionCard(
            title = "Staff Sign In",
            subtitle = "Connects directly to your Supabase backend with MFA enforcement.",
        ) {
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Staff email") },
                placeholder = { Text("owner@example.com") },
                leadingIcon = { Icon(Icons.Rounded.Email, contentDescription = null) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                leadingIcon = { Icon(Icons.Rounded.Lock, contentDescription = null) },
                trailingIcon = {
                    IconButton(onClick = { showPassword = !showPassword }) {
                        Icon(
                            if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                            contentDescription = if (showPassword) "Hide password" else "Show password",
                        )
                    }
                },
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                onClick = { vm.signIn(supabaseUrl, publishableKey, webAppUrl, email, password) },
                enabled = !state.busy,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 50.dp),
            ) {
                if (state.busy) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.onPrimary,
                    )
                    Spacer(Modifier.width(10.dp))
                }
                Text("Sign in to workspace", style = MaterialTheme.typography.labelLarge)
            }
        }

        // Server Connection Configuration
        SectionCard(
            title = "Server Connection",
            subtitle = if (state.config.isConfigured) {
                "Configured: ${state.config.supabaseUrl}"
            } else {
                "Set your Supabase URL and publishable/anon key"
            },
            trailing = {
                TextButton(onClick = { showServerSetup = !showServerSetup }) {
                    Text(if (showServerSetup) "Hide" else "Configure")
                }
            },
        ) {
            AnimatedVisibility(visible = showServerSetup) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = supabaseUrl,
                        onValueChange = { supabaseUrl = it },
                        label = { Text("Supabase URL") },
                        placeholder = { Text("https://project.supabase.co or http://10.0.2.2:54321") },
                        leadingIcon = { Icon(Icons.Rounded.Cloud, contentDescription = null) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = publishableKey,
                        onValueChange = { publishableKey = it },
                        label = { Text("Publishable / anon key") },
                        placeholder = { Text("sb_publishable_… or anon JWT") },
                        leadingIcon = { Icon(Icons.Rounded.Key, contentDescription = null) },
                        supportingText = {
                            Text("Never enter a service_role key or ID_ENCRYPTION_KEY on mobile.")
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = webAppUrl,
                        onValueChange = { webAppUrl = it },
                        label = { Text("Web app URL (optional)") },
                        placeholder = { Text("https://desk.unistay.example or http://10.0.2.2:3000") },
                        leadingIcon = { Icon(Icons.Rounded.OpenInBrowser, contentDescription = null) },
                        supportingText = {
                            Text("Used only to open server-protected Excel exports, checklist photos, and staff provisioning.")
                        },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedButton(
                        onClick = { vm.saveServerConfig(supabaseUrl, publishableKey, webAppUrl) },
                        enabled = !state.busy,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Save connection settings")
                    }
                }
            }
        }

        // Security Guarantee Footer
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
        ) {
            Row(
                modifier = Modifier.padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Icon(
                    Icons.Rounded.VerifiedUser,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(18.dp),
                )
                Text(
                    "HTTP is permitted only for local emulator hosts (10.0.2.2, 127.0.0.1, localhost). " +
                        "Remote servers must use HTTPS. Sessions are stored in Android Keystore AES-256-GCM and cleared on sign-out or disabled access.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        Text(
            "No offline fake login or demo bypass is included. Sign in with an active staff account.",
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
