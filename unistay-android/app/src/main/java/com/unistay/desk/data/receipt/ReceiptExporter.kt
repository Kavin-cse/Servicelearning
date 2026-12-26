package com.unistay.desk.data.receipt

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import com.unistay.desk.data.model.PaymentRow
import com.unistay.desk.data.model.PaymentVoidRow
import com.unistay.desk.data.model.Validation
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.io.FileOutputStream

object ReceiptExporter {
    fun buildTextReceipt(payment: PaymentRow, voidRow: PaymentVoidRow?): String {
        val s = payment.receiptSnapshot
        fun field(key: String) = s[key]?.jsonPrimitive?.contentOrNull.orEmpty()
        val pg = field("pg_name").ifBlank { "Unistay Boys PG" }
        val resident = field("resident_name").ifBlank { "Resident" }
        val room = field("room")
        val bed = field("bed")
        val location = if (room.isNotBlank() && bed.isNotBlank()) "$room / $bed" else "Not recorded"
        val recordedBy = field("staff_name").ifBlank { payment.recordedBy }
        val period = "${field("period_start")} to ${field("period_end")} (end exclusive)"
        return buildString {
            appendLine("$pg — Rent Receipt")
            appendLine("Receipt: ${payment.receiptNumber}")
            appendLine("Resident: $resident")
            appendLine("Room / Bed: $location")
            appendLine("Amount: ${Validation.formatInr(payment.amount, includePaise = true)}")
            appendLine("Date: ${Validation.formatDateLabel(payment.paymentDate)}")
            appendLine("Mode: ${payment.mode}")
            if (!payment.upiReference.isNullOrBlank()) appendLine("UPI Ref: ${payment.upiReference}")
            appendLine("Period: $period")
            appendLine("Recorded by: $recordedBy")
            if (voidRow != null) {
                appendLine("STATUS: VOID — ${voidRow.reason}")
            }
        }.trim()
    }

    fun shareText(context: Context, payment: PaymentRow, voidRow: PaymentVoidRow?) {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "UniStay Receipt ${payment.receiptNumber}")
            putExtra(Intent.EXTRA_TEXT, buildTextReceipt(payment, voidRow))
        }
        context.startActivity(Intent.createChooser(intent, "Share receipt"))
    }

    fun sharePdf(context: Context, payment: PaymentRow, voidRow: PaymentVoidRow?) {
        val dir = File(context.cacheDir, "receipts").apply { mkdirs() }
        val safeNumber = payment.receiptNumber.replace(Regex("[^A-Za-z0-9_-]"), "_")
        val file = File(dir, "$safeNumber.pdf")
        val doc = PdfDocument()
        val page = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, 1).create())
        val canvas = page.canvas

        val brandPaint = Paint().apply {
            color = Color.parseColor("#1D6857")
            isAntiAlias = true
        }
        canvas.drawRect(0f, 0f, 595f, 96f, brandPaint)

        val titlePaint = Paint().apply {
            color = Color.WHITE
            textSize = 22f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            isAntiAlias = true
        }
        val subtitlePaint = Paint().apply {
            color = Color.parseColor("#EDF5F1")
            textSize = 11f
            isAntiAlias = true
        }
        val s = payment.receiptSnapshot
        fun field(key: String) = s[key]?.jsonPrimitive?.contentOrNull.orEmpty()
        val pg = field("pg_name").ifBlank { "Unistay Boys PG" }
        canvas.drawText(pg, 42f, 48f, titlePaint)
        canvas.drawText("Permanent Rent Payment Receipt · Kanmanike, Bengaluru", 42f, 70f, subtitlePaint)

        val labelPaint = Paint().apply {
            color = Color.parseColor("#697676")
            textSize = 11f
            isAntiAlias = true
        }
        val valuePaint = Paint().apply {
            color = Color.parseColor("#182B2B")
            textSize = 13f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            isAntiAlias = true
        }
        val amountPaint = Paint().apply {
            color = Color.parseColor("#1D6857")
            textSize = 28f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            isAntiAlias = true
        }

        var y = 148f
        canvas.drawText("RECEIPT NUMBER", 42f, y, labelPaint)
        canvas.drawText(payment.receiptNumber, 42f, y + 18f, valuePaint)
        canvas.drawText("AMOUNT PAID", 360f, y, labelPaint)
        canvas.drawText(Validation.formatInr(payment.amount, includePaise = true), 360f, y + 26f, amountPaint)
        y += 66f

        val room = field("room")
        val bed = field("bed")
        val location = if (room.isNotBlank() && bed.isNotBlank()) "$room / $bed" else "Not recorded"
        val rows = mutableListOf(
            "Resident" to field("resident_name").ifBlank { "—" },
            "Room / Bed" to location,
            "Payment Date" to Validation.formatDateLabel(payment.paymentDate),
            "Mode" to payment.mode,
            "Billing Period" to "${field("period_start")} to ${field("period_end")} (end exclusive)",
            "Recorded By" to field("staff_name").ifBlank { payment.recordedBy },
        )
        if (!payment.upiReference.isNullOrBlank()) {
            rows.add("UPI Reference" to payment.upiReference)
        }
        rows.forEach { (label, value) ->
            canvas.drawText(label, 42f, y, labelPaint)
            canvas.drawText(value, 180f, y, valuePaint)
            y += 28f
        }

        if (voidRow != null) {
            val voidBg = Paint().apply { color = Color.parseColor("#FFF3F1") }
            val voidText = Paint().apply {
                color = Color.parseColor("#9E3426")
                textSize = 13f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                isAntiAlias = true
            }
            canvas.drawRoundRect(42f, y + 14f, 553f, y + 76f, 10f, 10f, voidBg)
            canvas.drawText("VOIDED PAYMENT", 58f, y + 38f, voidText)
            voidText.typeface = Typeface.DEFAULT
            voidText.textSize = 11f
            canvas.drawText("Reason: ${voidRow.reason.take(80)}", 58f, y + 58f, voidText)
        }

        canvas.drawText(
            "Generated by UniStay Desk Android · Immutable database receipt",
            42f,
            804f,
            labelPaint,
        )

        doc.finishPage(page)
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "UniStay Receipt ${payment.receiptNumber}")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Share receipt PDF"))
    }
}
