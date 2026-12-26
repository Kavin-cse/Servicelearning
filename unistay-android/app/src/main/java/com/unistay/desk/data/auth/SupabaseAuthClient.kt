package com.unistay.desk.data.auth

import com.unistay.desk.data.config.ServerConfig
import com.unistay.desk.data.model.AuthSession
import com.unistay.desk.data.model.AuthUser
import com.unistay.desk.data.model.MfaChallengeResponse
import com.unistay.desk.data.model.MfaEnrollResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

class AuthException(message: String, val statusCode: Int = 0) : Exception(message)

@Serializable
private data class PasswordSignInBody(val email: String, val password: String)

@Serializable
private data class RefreshBody(@SerialName("refresh_token") val refreshToken: String)

@Serializable
private data class EnrollFactorBody(
    @SerialName("factor_type") val factorType: String = "totp",
    @SerialName("friendly_name") val friendlyName: String,
)

@Serializable
private data class VerifyFactorBody(
    @SerialName("challenge_id") val challengeId: String,
    val code: String,
)

@Serializable
private data class UpdatePasswordBody(val password: String)

class SupabaseAuthClient(
    private val httpClient: OkHttpClient,
    private val json: Json = Json { ignoreUnknownKeys = true; encodeDefaults = true },
) {
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    suspend fun signInWithPassword(
        config: ServerConfig,
        email: String,
        password: String,
    ): AuthSession = withContext(Dispatchers.IO) {
        val body = json.encodeToString(PasswordSignInBody.serializer(), PasswordSignInBody(email.trim().lowercase(), password))
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/token?grant_type=password")
            .header("apikey", config.publishableKey)
            .header("Content-Type", "application/json")
            .post(body.toRequestBody(jsonMedia))
            .build()
        executeJson(request, "Sign-in unsuccessful. Check your credentials or server settings.") {
            json.decodeFromString(AuthSession.serializer(), it)
        }
    }

    suspend fun refreshSession(config: ServerConfig, refreshToken: String): AuthSession = withContext(Dispatchers.IO) {
        val body = json.encodeToString(RefreshBody.serializer(), RefreshBody(refreshToken))
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token")
            .header("apikey", config.publishableKey)
            .header("Content-Type", "application/json")
            .post(body.toRequestBody(jsonMedia))
            .build()
        executeJson(request, "Session expired. Sign in again.") {
            json.decodeFromString(AuthSession.serializer(), it)
        }
    }

    suspend fun signOut(config: ServerConfig, accessToken: String) = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/logout?scope=local")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .post("".toRequestBody(jsonMedia))
            .build()
        runCatching { httpClient.newCall(request).execute().close() }
    }

    suspend fun getUser(config: ServerConfig, accessToken: String): AuthUser = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/user")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .get()
            .build()
        executeJson(request, "Unable to load account details.") {
            json.decodeFromString(AuthUser.serializer(), it)
        }
    }

    suspend fun enrollTotp(
        config: ServerConfig,
        accessToken: String,
        friendlyName: String,
    ): MfaEnrollResponse = withContext(Dispatchers.IO) {
        val body = json.encodeToString(EnrollFactorBody.serializer(), EnrollFactorBody(friendlyName = friendlyName))
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/factors")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .header("Content-Type", "application/json")
            .post(body.toRequestBody(jsonMedia))
            .build()
        executeJson(request, "Unable to start authenticator setup. Check that TOTP is enabled in Supabase.") {
            json.decodeFromString(MfaEnrollResponse.serializer(), it)
        }
    }

    suspend fun challengeAndVerifyTotp(
        config: ServerConfig,
        accessToken: String,
        factorId: String,
        code: String,
    ): AuthSession = withContext(Dispatchers.IO) {
        val challengeRequest = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/factors/$factorId/challenge")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .header("Content-Type", "application/json")
            .post("{}".toRequestBody(jsonMedia))
            .build()
        val challenge = executeJson(challengeRequest, "Unable to start MFA challenge.") {
            json.decodeFromString(MfaChallengeResponse.serializer(), it)
        }
        val verifyBody = json.encodeToString(
            VerifyFactorBody.serializer(),
            VerifyFactorBody(challengeId = challenge.id, code = code.trim()),
        )
        val verifyRequest = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/factors/$factorId/verify")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .header("Content-Type", "application/json")
            .post(verifyBody.toRequestBody(jsonMedia))
            .build()
        executeJson(verifyRequest, "Code verification failed. Check your authenticator and try again.") {
            json.decodeFromString(AuthSession.serializer(), it)
        }
    }

    suspend fun unenrollFactor(
        config: ServerConfig,
        accessToken: String,
        factorId: String,
    ) = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/factors/$factorId")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .delete()
            .build()
        httpClient.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) {
                throw AuthException(parseError(resp.body?.string().orEmpty(), "Unable to remove authenticator."), resp.code)
            }
        }
    }

    /**
     * Matches src/app/actions/auth.ts: verify the old password in an isolated call
     * so the active AAL2 session is never downgraded.
     */
    suspend fun changePassword(
        config: ServerConfig,
        accessToken: String,
        email: String,
        currentPassword: String,
        newPassword: String,
    ) = withContext(Dispatchers.IO) {
        val verifySession = signInWithPassword(config, email, currentPassword)
        signOut(config, verifySession.accessToken)
        val body = json.encodeToString(UpdatePasswordBody.serializer(), UpdatePasswordBody(newPassword))
        val request = Request.Builder()
            .url("${config.supabaseUrl}/auth/v1/user")
            .header("apikey", config.publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .header("Content-Type", "application/json")
            .put(body.toRequestBody(jsonMedia))
            .build()
        httpClient.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) {
                throw AuthException(
                    parseError(resp.body?.string().orEmpty(), "Unable to change password. Sign in again and retry."),
                    resp.code,
                )
            }
        }
    }

    private fun <T> executeJson(request: Request, fallbackError: String, decode: (String) -> T): T {
        try {
            httpClient.newCall(request).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    throw AuthException(parseError(text, fallbackError), resp.code)
                }
                return decode(text)
            }
        } catch (e: AuthException) {
            throw e
        } catch (e: IOException) {
            throw AuthException("Cannot reach Supabase server. Check URL and network connection.")
        }
    }

    private fun parseError(raw: String, fallback: String): String {
        val obj = runCatching { json.decodeFromString(JsonObject.serializer(), raw) }.getOrNull() ?: return fallback
        return obj["msg"]?.jsonPrimitive?.contentOrNull
            ?: obj["error_description"]?.jsonPrimitive?.contentOrNull
            ?: obj["message"]?.jsonPrimitive?.contentOrNull
            ?: fallback
    }
}
