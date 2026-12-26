package com.unistay.desk.data.supabase

import com.unistay.desk.data.auth.AuthException
import com.unistay.desk.data.auth.SessionStore
import com.unistay.desk.data.auth.SupabaseAuthClient
import com.unistay.desk.data.config.ServerConfig
import com.unistay.desk.data.model.AuthSession
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationStrategy
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

class ApiException(message: String, val statusCode: Int = 0, val code: String? = null) : Exception(message)

class SupabaseRestClient(
    private val httpClient: OkHttpClient,
    private val authClient: SupabaseAuthClient,
    private val sessionStore: SessionStore,
    private val configProvider: () -> ServerConfig,
    private val onSessionInvalidated: () -> Unit,
    val json: Json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        explicitNulls = true
    },
) {
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private val refreshMutex = Mutex()

    suspend fun <T> get(
        tableOrView: String,
        query: String = "select=*",
        serializer: KSerializer<T>,
    ): T {
        val urlSuffix = if (query.isBlank()) "/rest/v1/$tableOrView" else "/rest/v1/$tableOrView?$query"
        val raw = executeWithRefresh(urlSuffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$urlSuffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Accept", "application/json")
                .get()
                .build()
        }
        return json.decodeFromString(serializer, raw)
    }

    suspend fun <B, T> insert(
        table: String,
        body: B,
        bodySerializer: SerializationStrategy<B>,
        responseSerializer: KSerializer<T>,
        query: String = "",
    ): T {
        val payload = json.encodeToString(bodySerializer, body)
        val suffix = if (query.isBlank()) "/rest/v1/$table" else "/rest/v1/$table?$query"
        val raw = executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .header("Prefer", "return=representation")
                .post(payload.toRequestBody(jsonMedia))
                .build()
        }
        return json.decodeFromString(responseSerializer, raw)
    }

    suspend fun <B> upsertUnit(
        table: String,
        body: B,
        bodySerializer: SerializationStrategy<B>,
        onConflict: String,
    ) {
        val payload = json.encodeToString(bodySerializer, body)
        val suffix = "/rest/v1/$table?on_conflict=$onConflict"
        executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .header("Prefer", "resolution=merge-duplicates,return=minimal")
                .post(payload.toRequestBody(jsonMedia))
                .build()
        }
    }

    suspend fun <B> patchUnit(
        table: String,
        filterQuery: String,
        body: B,
        bodySerializer: SerializationStrategy<B>,
    ) {
        val payload = json.encodeToString(bodySerializer, body)
        val suffix = "/rest/v1/$table?$filterQuery"
        executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .header("Prefer", "return=minimal")
                .patch(payload.toRequestBody(jsonMedia))
                .build()
        }
    }

    suspend fun deleteUnit(
        table: String,
        filterQuery: String,
    ) {
        val suffix = "/rest/v1/$table?$filterQuery"
        executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Prefer", "return=minimal")
                .delete()
                .build()
        }
    }

    suspend fun <T> rpc(
        name: String,
        serializer: KSerializer<T>,
    ): T {
        val suffix = "/rest/v1/rpc/$name"
        val raw = executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .post("{}".toRequestBody(jsonMedia))
                .build()
        }
        return json.decodeFromString(serializer, raw)
    }

    suspend fun <B, T> rpc(
        name: String,
        body: B,
        bodySerializer: SerializationStrategy<B>,
        responseSerializer: KSerializer<T>,
    ): T {
        val payload = json.encodeToString(bodySerializer, body)
        val suffix = "/rest/v1/rpc/$name"
        val raw = executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .post(payload.toRequestBody(jsonMedia))
                .build()
        }
        return json.decodeFromString(responseSerializer, raw)
    }

    suspend fun <B> rpcUnit(
        name: String,
        body: B,
        bodySerializer: SerializationStrategy<B>,
    ) {
        val payload = json.encodeToString(bodySerializer, body)
        val suffix = "/rest/v1/rpc/$name"
        executeWithRefresh(suffix) { config, token ->
            Request.Builder()
                .url("${config.supabaseUrl}$suffix")
                .header("apikey", config.publishableKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .post(payload.toRequestBody(jsonMedia))
                .build()
        }
    }

    private suspend fun executeWithRefresh(
        endpointLabel: String,
        buildRequest: (ServerConfig, String) -> Request,
    ): String = withContext(Dispatchers.IO) {
        val config = configProvider()
        if (!config.isConfigured) {
            throw ApiException("Supabase server is not configured yet.")
        }
        val session = sessionStore.load()
            ?: run {
                onSessionInvalidated()
                throw ApiException("Sign in required.", statusCode = 401)
            }
        val firstAttempt = executeRaw(buildRequest(config, session.accessToken))
        if (firstAttempt.statusCode != 401) {
            if (firstAttempt.statusCode !in 200..299) {
                throw toApiException(firstAttempt.statusCode, firstAttempt.body, endpointLabel)
            }
            return@withContext firstAttempt.body
        }

        // Attempt a single serialized refresh using the stored refresh token.
        val refreshed: AuthSession = refreshMutex.withLock {
            val latest = sessionStore.load() ?: return@withLock null
            if (latest.accessToken != session.accessToken) {
                return@withLock latest
            }
            try {
                authClient.refreshSession(config, latest.refreshToken).also { sessionStore.save(it) }
            } catch (_: AuthException) {
                null
            }
        } ?: run {
            sessionStore.clear()
            onSessionInvalidated()
            throw ApiException("Session expired. Sign in again.", statusCode = 401)
        }

        val retry = executeRaw(buildRequest(config, refreshed.accessToken))
        if (retry.statusCode == 401) {
            sessionStore.clear()
            onSessionInvalidated()
            throw ApiException("Session expired. Sign in again.", statusCode = 401)
        }
        if (retry.statusCode !in 200..299) {
            throw toApiException(retry.statusCode, retry.body, endpointLabel)
        }
        retry.body
    }

    private data class RawResponse(val statusCode: Int, val body: String)

    private fun executeRaw(request: Request): RawResponse {
        try {
            httpClient.newCall(request).execute().use { resp ->
                return RawResponse(resp.code, resp.body?.string().orEmpty())
            }
        } catch (_: IOException) {
            throw ApiException("Network error. Cannot reach Supabase server.")
        }
    }

    private fun toApiException(status: Int, body: String, endpoint: String): ApiException {
        val obj = runCatching { json.decodeFromString(JsonObject.serializer(), body) }.getOrNull()
        val message = obj?.get("message")?.jsonPrimitive?.contentOrNull
        val hint = obj?.get("hint")?.jsonPrimitive?.contentOrNull
        val code = obj?.get("code")?.jsonPrimitive?.contentOrNull
        val readable = when {
            code == "42501" -> message ?: "Access denied. Check your staff access or MFA status."
            code == "23505" -> "A matching record already exists."
            !message.isNullOrBlank() && !hint.isNullOrBlank() -> "$message ($hint)"
            !message.isNullOrBlank() -> message
            status == 403 -> "Access denied for $endpoint."
            else -> "Request failed ($status) for $endpoint."
        }
        return ApiException(readable, statusCode = status, code = code)
    }
}
