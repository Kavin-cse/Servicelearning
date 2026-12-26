package com.unistay.desk

import com.unistay.desk.data.model.BedConfigItem
import com.unistay.desk.data.model.Validation
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class ValidationAndPaymentTest {

    private val dueId = UUID.randomUUID().toString()
    private val reqId = UUID.randomUUID().toString()

    @Test
    fun paymentValidationPreservesIdempotencyAndRules() {
        val ok = Validation.validatePayment(
            dueId = dueId,
            amountRaw = "12000.50",
            paymentDate = "2026-12-20",
            mode = "UPI",
            requestId = reqId,
            upiReferenceRaw = "UTR123456",
            maxOutstanding = 12500.0,
            todayIso = "2026-12-24",
        )
        assertTrue(ok.isSuccess)
        assertEquals(reqId, ok.getOrThrow().requestId)
        assertEquals("UTR123456", ok.getOrThrow().upiReference)

        // Cash cannot carry a UPI reference
        assertTrue(
            Validation.validatePayment(dueId, "5000", "2026-12-20", "cash", reqId, "UTR999", 6000.0, "2026-12-24").isFailure,
        )
        // Overpayment rejected
        assertTrue(
            Validation.validatePayment(dueId, "6001", "2026-12-20", "cash", reqId, "", 6000.0, "2026-12-24").isFailure,
        )
        // Future date rejected
        assertTrue(
            Validation.validatePayment(dueId, "5000", "2026-12-25", "cash", reqId, "", 6000.0, "2026-12-24").isFailure,
        )
        // More than 2 decimals rejected
        assertTrue(
            Validation.validatePayment(dueId, "5000.123", "2026-12-20", "cash", reqId, "", 6000.0, "2026-12-24").isFailure,
        )
    }

    @Test
    fun moneyAndVoidReasonValidation() {
        assertEquals(12000.0, Validation.parsePositiveMoney("12000")!!, 0.0)
        assertEquals(999999.99, Validation.parsePositiveMoney("999999.99")!!, 0.0)
        assertNull(Validation.parsePositiveMoney("0"))
        assertNull(Validation.parsePositiveMoney("-50"))
        assertNull(Validation.parsePositiveMoney("1000000"))
        assertNull(Validation.parsePositiveMoney("10.555"))

        assertNotNull(Validation.validateVoidReason("ab"))
        assertNull(Validation.validateVoidReason("Duplicate UPI entry"))
        assertNotNull(Validation.validateVoidReason("x".repeat(501)))
    }

    @Test
    fun residentAndNoticeAndRoomValidation() {
        val resident = Validation.validateResident(
            name = "Arjun Rao",
            phone = "+919876543210",
            guardianName = "Mahesh Rao",
            guardianPhone = "9876501234",
            collegeOrWorkplace = "RVCE",
            idType = "aadhaar",
            idLastFour = "48ab",
        )
        assertTrue(resident.isSuccess)
        assertEquals("48AB", resident.getOrThrow().idLastFour)

        assertTrue(
            Validation.validateResident("A", "123", "G", "9876543210", "", "aadhaar", "1234").isFailure,
        )
        assertTrue(
            Validation.validateNotice("Water maintenance", "Tank cleaning tomorrow", true, true, false).isFailure,
        )
        assertTrue(
            Validation.validateNotice("Water maintenance", "Tank cleaning tomorrow", true, true, true).isSuccess,
        )

        assertNull(Validation.validateRoomBeds(204, listOf(BedConfigItem("A", "204-1"), BedConfigItem("B", "204-2"))))
        assertNotNull(Validation.validateRoomBeds(701, listOf(BedConfigItem("A", "701-1"))))
        assertNotNull(Validation.validateRoomBeds(204, listOf(BedConfigItem("A", "1"), BedConfigItem("A", "2"))))
        assertNotNull(Validation.validateRoomBeds(204, listOf(BedConfigItem("A", "1"), BedConfigItem("B", "1"))))
    }

    @Test
    fun passwordPolicyMatchesBackend() {
        assertNull(Validation.validatePassword("StrongPass#2026"))
        assertNotNull(Validation.validatePassword("Short1!"))
        assertNotNull(Validation.validatePassword("nouppercase123!"))
        assertNotNull(Validation.validatePassword("NoDigitsHere!!"))
        assertNotNull(Validation.validatePassword("NoSymbolsHere12"))
    }
}
