package com.unistay.desk.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.ReportTrendPoint
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular
import androidx.compose.ui.platform.LocalContext

@Composable
fun ReportsScreen(state: AppUiState, vm: AppViewModel) {
    val context = LocalContext.current
    var monthInput by remember(state.reportMonth) { mutableStateOf(state.reportMonth) }
    val report = state.monthlyReport

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            SectionCard(title = "Monthly Financial Summary") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = monthInput,
                        onValueChange = { monthInput = it },
                        label = { Text("Month (YYYY-MM)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        onClick = { vm.loadMonthlyReport(monthInput.trim()) },
                        enabled = !state.busy && Validation.isValidMonth(monthInput),
                        modifier = Modifier.heightIn(min = 52.dp),
                    ) { Text("Load") }
                }

                val webUrl = state.config.webAppUrl
                if (webUrl.isNotBlank()) {
                    OutlinedButton(
                        onClick = {
                            val target = "$webUrl/api/reports/export?month=${state.reportMonth}"
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target)))
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.Download, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Open Excel export in web browser (.xlsx)")
                    }
                } else {
                    Text(
                        "Excel (.xlsx) export is generated server-side by /api/reports/export using web session cookies. Configure the Web App URL in Account/Setup to open it.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (report == null && state.busy) {
            item { LoadingStateView("Generating report…") }
        } else if (report == null) {
            item {
                EmptyStateView(
                    title = "No report loaded",
                    description = "Select a billing month to run monthly_report.",
                    icon = Icons.Rounded.BarChart,
                )
            }
        } else {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiCard(
                            label = "Collected",
                            value = Validation.formatInr(report.collected),
                            caption = "Excludes voids",
                            icon = Icons.Rounded.Payments,
                            tone = PillTone.SUCCESS,
                            modifier = Modifier.weight(1f),
                        )
                        KpiCard(
                            label = "Billed",
                            value = Validation.formatInr(report.billed),
                            caption = "Pending ${Validation.formatInr(report.pending)}",
                            icon = Icons.AutoMirrored.Rounded.ReceiptLong,
                            tone = if (report.pending > 0) PillTone.WARNING else PillTone.NEUTRAL,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        KpiCard(
                            label = "Occupancy",
                            value = "${report.occupancy}%",
                            caption = "${report.occupied} / ${report.beds} beds",
                            icon = Icons.Rounded.Bed,
                            tone = PillTone.SUCCESS,
                            modifier = Modifier.weight(1f),
                        )
                        KpiCard(
                            label = "Vacant Beds",
                            value = "${report.vacant}",
                            caption = "As of ${Validation.formatDateLabel(report.asOf)}",
                            icon = Icons.Rounded.MeetingRoom,
                            tone = PillTone.NEUTRAL,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            if (report.trend.isNotEmpty()) {
                item {
                    SectionCard(title = "6-Month Collection Trend") {
                        TrendBarChart(points = report.trend)
                    }
                }
            }

            item {
                Text("Payments in ${report.month} (${report.payments.size})", style = MaterialTheme.typography.titleMedium)
            }
            if (report.payments.isEmpty()) {
                item {
                    SectionCard {
                        Text("No receipts recorded for this month.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            } else {
                items(report.payments, key = { it.id }) { p ->
                    SectionCard(
                        title = p.receiptNumber,
                        subtitle = "${p.resident} · ${Validation.formatDateLabel(p.paymentDate)} · ${p.mode}",
                        trailing = {
                            if (p.voidReason != null) {
                                StatusPill("VOID", PillTone.DANGER)
                            } else {
                                Text(Validation.formatInr(p.amount, true), style = MaterialTheme.typography.titleMedium.tabular())
                            }
                        },
                    ) {
                        if (p.voidReason != null) {
                            Text("Void reason: ${p.voidReason}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TrendBarChart(points: List<ReportTrendPoint>) {
    val maxVal = (points.maxOfOrNull { it.collected } ?: 0.0).coerceAtLeast(1.0)
    val barColor = MaterialTheme.colorScheme.primary
    val trackColor = MaterialTheme.colorScheme.surfaceVariant
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp)
                .padding(top = 8.dp),
        ) {
            val count = points.size
            val slotWidth = size.width / count
            val barWidth = (slotWidth * 0.56f).coerceAtMost(48.dp.toPx())
            points.forEachIndexed { idx, pt ->
                val x = idx * slotWidth + (slotWidth - barWidth) / 2f
                val fraction = (pt.collected / maxVal).toFloat().coerceIn(0f, 1f)
                val barHeight = (size.height * fraction).coerceAtLeast(4.dp.toPx())
                drawRoundRect(
                    color = trackColor,
                    topLeft = Offset(x, 0f),
                    size = Size(barWidth, size.height),
                    cornerRadius = CornerRadius(6.dp.toPx(), 6.dp.toPx()),
                )
                drawRoundRect(
                    color = barColor,
                    topLeft = Offset(x, size.height - barHeight),
                    size = Size(barWidth, barHeight),
                    cornerRadius = CornerRadius(6.dp.toPx(), 6.dp.toPx()),
                )
            }
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            points.forEach { pt ->
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                    Text(pt.month.takeLast(2), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        Validation.formatInr(pt.collected).replace("₹", ""),
                        style = MaterialTheme.typography.labelSmall.tabular(),
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}
