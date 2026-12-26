package com.unistay.desk

import android.app.Application
import com.unistay.desk.data.auth.SessionStore
import com.unistay.desk.data.auth.SupabaseAuthClient
import com.unistay.desk.data.config.ConfigStore
import com.unistay.desk.data.config.KeystoreStorage
import com.unistay.desk.data.supabase.SupabaseRestClient
import com.unistay.desk.data.supabase.UniStayRepository
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

class UniStayApp : Application() {
    lateinit var configStore: ConfigStore
        private set
    lateinit var sessionStore: SessionStore
        private set
    lateinit var authClient: SupabaseAuthClient
        private set
    lateinit var restClient: SupabaseRestClient
        private set
    lateinit var repository: UniStayRepository
        private set

    var onSessionExpired: (() -> Unit)? = null

    override fun onCreate() {
        super.onCreate()
        val secureStorage = KeystoreStorage(this)
        configStore = ConfigStore(secureStorage)
        sessionStore = SessionStore(secureStorage)
        val okHttp = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .writeTimeout(25, TimeUnit.SECONDS)
            .build()
        authClient = SupabaseAuthClient(okHttp)
        restClient = SupabaseRestClient(
            httpClient = okHttp,
            authClient = authClient,
            sessionStore = sessionStore,
            configProvider = { configStore.load() },
            onSessionInvalidated = { onSessionExpired?.invoke() },
        )
        repository = UniStayRepository(restClient)
    }
}
