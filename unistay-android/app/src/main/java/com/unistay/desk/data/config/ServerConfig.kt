package com.unistay.desk.data.config

import java.net.URI
import java.util.Base64
import java.util.Locale

data class ServerConfig(
    val supabaseUrl: String = "",
    val publishableKey: String = "",
    val webAppUrl: String = "",
) {
    val isConfigured: Boolean
        get() = supabaseUrl.isNotBlank() && publishableKey.isNotBlank()
}

sealed interface UrlValidationResult {
    data class Valid(val normalizedUrl: String) : UrlValidationResult
    data class Invalid(val message: String) : UrlValidationResult
}

/**
 * Mirrors network_security_config.xml exactly:
 * - HTTPS is required for every remote origin.
 * - Cleartext HTTP is allowed strictly for local/emulator dev hosts.
 */
object UrlPolicy {
    val LOCAL_CLEARTEXT_HOSTS = setOf("10.0.2.2", "127.0.0.1", "localhost")

    fun validateOrigin(raw: String, fieldName: String = "URL"): UrlValidationResult {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isEmpty()) {
            return UrlValidationResult.Invalid("Enter a valid $fieldName.")
        }
        val uri = try {
            URI(trimmed)
        } catch (_: Exception) {
            return UrlValidationResult.Invalid("$fieldName is not a valid URL.")
        }
        val scheme = uri.scheme?.lowercase(Locale.ROOT)
        val host = uri.host?.lowercase(Locale.ROOT)
        if (scheme != "http" && scheme != "https") {
            return UrlValidationResult.Invalid("$fieldName must use HTTPS (or HTTP only for localhost / 10.0.2.2).")
        }
        if (host.isNullOrBlank()) {
            return UrlValidationResult.Invalid("$fieldName must include a host.")
        }
        if (!uri.rawUserInfo.isNullOrEmpty()) {
            return UrlValidationResult.Invalid("$fieldName must not contain embedded credentials.")
        }
        if (!uri.rawQuery.isNullOrEmpty() || !uri.rawFragment.isNullOrEmpty()) {
            return UrlValidationResult.Invalid("$fieldName must not include query parameters or fragments.")
        }
        if (uri.port != -1 && uri.port !in 1..65535) {
            return UrlValidationResult.Invalid("$fieldName has an invalid port.")
        }
        if (scheme == "http" && host !in LOCAL_CLEARTEXT_HOSTS) {
            return UrlValidationResult.Invalid(
                "HTTPS is required for $host. HTTP is allowed only for 10.0.2.2, 127.0.0.1, or localhost.",
            )
        }
        val cleanPath = uri.rawPath?.trimEnd('/').orEmpty()
        val portSuffix = if (uri.port == -1) "" else ":${uri.port}"
        return UrlValidationResult.Valid("$scheme://$host$portSuffix$cleanPath")
    }

    fun validateOptionalOrigin(raw: String, fieldName: String = "Web app URL"): UrlValidationResult {
        if (raw.isBlank()) return UrlValidationResult.Valid("")
        return validateOrigin(raw, fieldName)
    }

    /**
     * Defense-in-depth guard: refuse privileged service_role keys in the mobile client.
     */
    fun validatePublishableKey(raw: String): String? {
        val key = raw.trim()
        if (key.isEmpty()) return "Enter the Supabase anon or publishable key."
        if (key.startsWith("sb_secret_", ignoreCase = true)) {
            return "Secret/service-role keys are forbidden in the Android app. Use the publishable/anon key."
        }
        val parts = key.split(".")
        if (parts.size == 3) {
            val payload = runCatching {
                val decoded = Base64.getUrlDecoder().decode(parts[1])
                String(decoded, Charsets.UTF_8)
            }.getOrNull()
            if (payload != null && payload.contains("\"role\"") &&
                Regex("\"role\"\\s*:\\s*\"service_role\"", RegexOption.IGNORE_CASE).containsMatchIn(payload)
            ) {
                return "A service_role JWT must never be placed in the Android app. Use the anon/publishable key."
            }
        }
        return null
    }
}

class ConfigStore(private val storage: SecureStringStore) {
    fun load(): ServerConfig = ServerConfig(
        supabaseUrl = storage.getString(KEY_SUPABASE_URL).orEmpty(),
        publishableKey = storage.getString(KEY_PUBLISHABLE_KEY).orEmpty(),
        webAppUrl = storage.getString(KEY_WEB_APP_URL).orEmpty(),
    )

    fun save(config: ServerConfig) {
        storage.putString(KEY_SUPABASE_URL, config.supabaseUrl.trim().trimEnd('/'))
        storage.putString(KEY_PUBLISHABLE_KEY, config.publishableKey.trim())
        if (config.webAppUrl.isBlank()) {
            storage.remove(KEY_WEB_APP_URL)
        } else {
            storage.putString(KEY_WEB_APP_URL, config.webAppUrl.trim().trimEnd('/'))
        }
    }

    fun clear() {
        storage.clearKeys(KEY_SUPABASE_URL, KEY_PUBLISHABLE_KEY, KEY_WEB_APP_URL)
    }

    private companion object {
        const val KEY_SUPABASE_URL = "cfg_supabase_url"
        const val KEY_PUBLISHABLE_KEY = "cfg_publishable_key"
        const val KEY_WEB_APP_URL = "cfg_web_app_url"
    }
}
