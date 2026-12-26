package com.unistay.desk.data.auth

import com.unistay.desk.data.config.SecureStringStore
import com.unistay.desk.data.model.AuthSession
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class SessionStore(
    private val storage: SecureStringStore,
    private val json: Json = Json { ignoreUnknownKeys = true },
) {
    fun load(): AuthSession? {
        val raw = storage.getString(KEY_SESSION) ?: return null
        return runCatching { json.decodeFromString<AuthSession>(raw) }.getOrElse {
            clear()
            null
        }
    }

    fun save(session: AuthSession) {
        storage.putString(KEY_SESSION, json.encodeToString(session))
    }

    fun clear() {
        storage.clearKeys(KEY_SESSION)
    }

    private companion object {
        const val KEY_SESSION = "auth_session_v1"
    }
}
