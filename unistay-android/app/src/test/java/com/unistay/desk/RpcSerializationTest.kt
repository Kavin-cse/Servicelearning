package com.unistay.desk

import com.unistay.desk.data.model.*
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RpcSerializationTest {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        explicitNulls = true
    }

    @Test
    fun recordPaymentPayloadMatchesSqlSignature() {
        val payload = RecordPaymentRpc(
            dueId = "11111111-1111-1111-1111-111111111111",
            amount = 9000.0,
            paymentDate = "2026-12-24",
            mode = "cash",
            requestId = "22222222-2222-2222-2222-222222222222",
            upiReference = null,
        )
        val obj = json.parseToJsonElement(json.encodeToString(RecordPaymentRpc.serializer(), payload)).jsonObject
        assertEquals(
            setOf("p_due_id", "p_amount", "p_payment_date", "p_mode", "p_request_id", "p_upi_reference"),
            obj.keys,
        )
        assertEquals("cash", obj["p_mode"]?.jsonPrimitive?.content)
        assertEquals("null", obj["p_upi_reference"].toString())
    }

    @Test
    fun configureBedsAndTenancyAndVacatePayloadsMatchSqlSignatures() {
        val bedsObj = json.parseToJsonElement(
            json.encodeToString(
                ConfigureBedsRpc.serializer(),
                ConfigureBedsRpc(201, listOf(BedConfigItem("A", "C-1"))),
            ),
        ).jsonObject
        assertEquals(setOf("p_room_id", "p_beds"), bedsObj.keys)
        assertEquals(
            setOf("label", "cupboard_number"),
            bedsObj["p_beds"]!!.jsonArray[0].jsonObject.keys,
        )

        val tenancyObj = json.parseToJsonElement(
            json.encodeToString(
                StartTenancyRpc.serializer(),
                StartTenancyRpc("r1", "b1", "2026-12-01", 11500.0),
            ),
        ).jsonObject
        assertEquals(setOf("p_resident_id", "p_bed_id", "p_move_in", "p_override"), tenancyObj.keys)

        val transferObj = json.parseToJsonElement(
            json.encodeToString(TransferBedRpc.serializer(), TransferBedRpc("t1", "b2", "2026-12-10")),
        ).jsonObject
        assertEquals(setOf("p_tenancy_id", "p_bed_id", "p_date"), transferObj.keys)

        val voidObj = json.parseToJsonElement(
            json.encodeToString(VoidPaymentRpc.serializer(), VoidPaymentRpc("p1", "Entered twice")),
        ).jsonObject
        assertEquals(setOf("p_payment_id", "p_reason"), voidObj.keys)

        val staffObj = json.parseToJsonElement(
            json.encodeToString(SetWardenEnabledRpc.serializer(), SetWardenEnabledRpc("u1", false)),
        ).jsonObject
        assertEquals(setOf("p_user_id", "p_enabled"), staffObj.keys)
    }

    @Test
    fun parsesStaffAccessContextAndMonthlyReport() {
        val access = json.decodeFromString(
            StaffAccessContext.serializer(),
            """{"user_id":"u1","display_name":"Kavin","role":"warden","enabled":true,"requires_mfa":true,"aal":"aal1"}""",
        )
        assertTrue(access.needsMfaChallenge)
        assertEquals("Warden", access.roleLabel)

        val report = json.decodeFromString(
            MonthlyReport.serializer(),
            """
            {
              "month":"2026-12",
              "as_of":"2026-12-24T12:00:00Z",
              "pg_name":"Unistay Boys PG",
              "collected":90000,
              "billed":120000,
              "pending":30000,
              "beds":48,
              "occupied":32,
              "vacant":16,
              "occupancy":66.7,
              "dues":[],
              "payments":[],
              "trend":[{"month":"2026-11","collected":85000},{"month":"2026-12","collected":90000}]
            }
            """.trimIndent(),
        )
        assertEquals(48, report.beds)
        assertEquals(2, report.trend.size)
        assertNull(report.dues.firstOrNull())
    }
}
