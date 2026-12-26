package com.unistay.desk.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.BedConfigItem
import com.unistay.desk.data.model.BedStatusRow
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.tabular

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RoomsScreen(state: AppUiState, vm: AppViewModel) {
    val bundle = state.roomBundle
    var selectedFloor by remember { mutableIntStateOf(1) }
    var editingRoomId by remember { mutableStateOf<Int?>(null) }

    if (bundle == null && state.busy) {
        LoadingStateView("Loading rooms and beds…")
        return
    }

    val bedsByRoom = bundle?.beds?.groupBy { it.roomId }.orEmpty()
    val ratesBySharing = bundle?.rates?.associate { it.sharingType to it.monthlyAmount }.orEmpty()
    val floorRoomIds = (1..8).map { selectedFloor * 100 + it }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                (1..6).forEach { floor ->
                    FilterChip(
                        selected = selectedFloor == floor,
                        onClick = { selectedFloor = floor },
                        label = { Text("F$floor") },
                        modifier = Modifier.heightIn(min = 48.dp),
                    )
                }
            }
        }

        item {
            val floorBeds = floorRoomIds.flatMap { bedsByRoom[it].orEmpty() }
            val free = floorBeds.count { it.status == "vacant" }
            val occupied = floorBeds.count { it.status != "vacant" }
            SectionCard(
                title = "Floor $selectedFloor Overview",
                subtitle = "${floorBeds.size} configured beds · $occupied occupied · $free vacant",
            ) {
                if (ratesBySharing.isNotEmpty()) {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ratesBySharing.forEach { (sh, amt) ->
                            StatusPill("${sh}-sh: ${Validation.formatInr(amt)}", PillTone.NEUTRAL)
                        }
                    }
                }
            }
        }

        item {
            // 2-column grid of the 8 rooms on the selected floor
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                floorRoomIds.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        pair.forEach { roomId ->
                            val beds = bedsByRoom[roomId].orEmpty()
                            val free = beds.count { it.status == "vacant" }
                            val notice = beds.count { it.status == "notice_period" }
                            val sharing = beds.size
                            val rate = ratesBySharing[sharing]
                            RoomTile(
                                roomId = roomId,
                                beds = beds,
                                freeCount = free,
                                noticeCount = notice,
                                rate = rate,
                                modifier = Modifier.weight(1f),
                                onClick = { editingRoomId = roomId },
                            )
                        }
                    }
                }
            }
        }
    }

    if (editingRoomId != null) {
        val roomId = editingRoomId!!
        val existingBeds = bedsByRoom[roomId].orEmpty()
        ConfigureBedsSheet(
            roomId = roomId,
            existingBeds = existingBeds,
            busy = state.busy,
            onDismiss = { editingRoomId = null },
            onSave = { list -> vm.configureBeds(roomId, list) { editingRoomId = null } },
        )
    }
}

@Composable
private fun RoomTile(
    roomId: Int,
    beds: List<BedStatusRow>,
    freeCount: Int,
    noticeCount: Int,
    rate: Double?,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Card(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(
            1.dp,
            if (freeCount > 0) MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)
            else MaterialTheme.colorScheme.outlineVariant,
        ),
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Room $roomId", style = MaterialTheme.typography.titleMedium.tabular())
                Icon(Icons.Rounded.Settings, contentDescription = "Configure", modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (beds.isEmpty()) {
                StatusPill("Not configured", PillTone.NEUTRAL)
                Text("Tap to add beds", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StatusPill("${beds.size}-sh", PillTone.NEUTRAL)
                    StatusPill(
                        "$freeCount free",
                        if (freeCount > 0) PillTone.SUCCESS else PillTone.DANGER,
                    )
                }
                if (noticeCount > 0) {
                    StatusPill("$noticeCount notice", PillTone.WARNING)
                }
                if (rate != null) {
                    Text(
                        "${Validation.formatInr(rate)}/mo",
                        style = MaterialTheme.typography.bodyMedium.tabular(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ConfigureBedsSheet(
    roomId: Int,
    existingBeds: List<BedStatusRow>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (List<BedConfigItem>) -> Unit,
) {
    val rows = remember(roomId, existingBeds) {
        mutableStateListOf<BedConfigItem>().apply {
            if (existingBeds.isEmpty()) {
                add(BedConfigItem("A", "$roomId-1"))
                add(BedConfigItem("B", "$roomId-2"))
            } else {
                existingBeds.forEach { add(BedConfigItem(it.label, it.cupboardNumber)) }
            }
        }
    }
    var localError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Configure Room $roomId", style = MaterialTheme.typography.headlineMedium)
            Text(
                "Saves via configure_beds RPC. Occupied beds cannot be removed or resized until residents move out.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            localError?.let { MessageBanner(it, isError = true) }

            rows.forEachIndexed { idx, bed ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = bed.label,
                        onValueChange = { rows[idx] = bed.copy(label = it) },
                        label = { Text("Bed") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        value = bed.cupboardNumber,
                        onValueChange = { rows[idx] = bed.copy(cupboardNumber = it) },
                        label = { Text("Cupboard") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(
                        onClick = { if (rows.size > 1) rows.removeAt(idx) },
                        enabled = rows.size > 1,
                    ) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Remove bed")
                    }
                }
            }

            if (rows.size < 12) {
                OutlinedButton(
                    onClick = {
                        val nextChar = ('A' + rows.size).toString()
                        rows.add(BedConfigItem(nextChar, "$roomId-${rows.size + 1}"))
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Rounded.Add, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Add bed")
                }
            }

            Button(
                onClick = {
                    val err = Validation.validateRoomBeds(roomId, rows.toList())
                    if (err != null) {
                        localError = err
                    } else {
                        localError = null
                        onSave(rows.toList())
                    }
                },
                enabled = !busy,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            ) {
                Text("Save bed configuration")
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
