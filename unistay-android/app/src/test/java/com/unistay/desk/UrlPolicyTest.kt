package com.unistay.desk

import com.unistay.desk.data.config.UrlPolicy
import com.unistay.desk.data.config.UrlValidationResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

class UrlPolicyTest {

    @Test
    fun allowsHttpsForRemoteOriginsAndStripsTrailingSlash() {
        val result = UrlPolicy.validateOrigin("https://abc123.supabase.co///", "Supabase URL")
        assertTrue(result is UrlValidationResult.Valid)
        assertEquals("https://abc123.supabase.co", (result as UrlValidationResult.Valid).normalizedUrl)
    }

    @Test
    fun allowsCleartextHttpOnlyForLoopbackAndEmulator() {
        listOf(
            "http://10.0.2.2:54321",
            "http://127.0.0.1:54321",
            "http://localhost:3000",
            "HTTP://LOCALHOST:54321/",
        ).forEach { url ->
            assertTrue("Expected valid: $url", UrlPolicy.validateOrigin(url) is UrlValidationResult.Valid)
        }
    }

    @Test
    fun rejectsCleartextHttpForNonLocalHostsAndUnsafeUrls() {
        listOf(
            "http://example.com",
            "http://192.168.1.10:54321",
            "http://10.0.2.2.evil.com:54321",
            "ftp://example.com",
            "https://user:pass@example.com",
            "https://example.com?token=1",
            "https://example.com#frag",
            "",
        ).forEach { url ->
            assertTrue("Expected invalid: $url", UrlPolicy.validateOrigin(url) is UrlValidationResult.Invalid)
        }
    }

    @Test
    fun optionalWebUrlAcceptsBlankButEnforcesHttpsWhenPresent() {
        assertEquals(UrlValidationResult.Valid(""), UrlPolicy.validateOptionalOrigin("   "))
        assertTrue(UrlPolicy.validateOptionalOrigin("http://evil.example") is UrlValidationResult.Invalid)
        assertTrue(UrlPolicy.validateOptionalOrigin("https://desk.example.com") is UrlValidationResult.Valid)
    }

    @Test
    fun rejectsServiceRoleAndSecretKeys() {
        val header = Base64.getUrlEncoder().withoutPadding().encodeToString("""{"alg":"HS256","typ":"JWT"}""".toByteArray())
        val servicePayload = Base64.getUrlEncoder().withoutPadding().encodeToString("""{"role":"service_role"}""".toByteArray())
        val anonPayload = Base64.getUrlEncoder().withoutPadding().encodeToString("""{"role":"anon"}""".toByteArray())

        assertNotNull(UrlPolicy.validatePublishableKey("$header.$servicePayload.sig"))
        assertNotNull(UrlPolicy.validatePublishableKey("sb_secret_abcdef"))
        assertNull(UrlPolicy.validatePublishableKey("$header.$anonPayload.sig"))
        assertNull(UrlPolicy.validatePublishableKey("sb_publishable_safe_key"))
    }
}
