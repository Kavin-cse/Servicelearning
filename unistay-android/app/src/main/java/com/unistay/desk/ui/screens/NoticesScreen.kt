package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.unistay.desk.data.model.NoticeRow
import com.unistay.desk.data.model.Validation
import com.unistay.desk.ui.components.*
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NoticesScreen(state: AppUiState, vm: AppViewModel) {
    var editing by remember { mutableStateOf<NoticeRow?>(null) }
    var showForm by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<NoticeRow?>(null) }

    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 88.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (state.notices.isEmpty() && !state.busy) {
                item {
                    EmptyStateView(
                        title = "No notices yet",
                        description = "Create an internal announcement or a carefully reviewed public notice.",
                        icon = Icons.Rounded.Campaign,
                        actionLabel = "New notice",
                        onAction = {
                            editing = null
                            showForm = true
                        },
                    )
                }
            } else {
                items(state.notices, key = { it.id }) { notice ->
                    val author = notice.createdBy?.let { state.noticeAuthors[it] } ?: "Staff"
                    SectionCard(
                        title = notice.title,
                        subtitle = "By $author · ${Validation.formatDateLabel(notice.createdAt)}",
                        trailing = {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (notice.pinned) StatusPill("Pinned", PillTone.WARNING)
                                StatusPill(
                                    if (notice.isPublic) "Public" else "Staff",
                                    if (notice.isPublic) PillTone.SUCCESS else PillTone.NEUTRAL,
                                )
                            }
                        },
                    ) {
                        Text(notice.body, style = MaterialTheme.typography.bodyMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    editing = notice
                                    showForm = true
                                },
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Rounded.Edit, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Edit")
                            }
                            TextButton(
                                onClick = { deleteTarget = notice },
                                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Rounded.Delete, null, Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Delete")
                            }
                        }
                    }
                }
            }
        }

        FloatingActionButton(
            onClick = {
                editing = null
                showForm = true
            },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(16.dp),
        ) {
            Icon(Icons.Rounded.Add, contentDescription = "Create notice")
        }
    }

    if (showForm) {
        NoticeFormSheet(
            existing = editing,
            busy = state.busy,
            onDismiss = { showForm = false },
            onSave = { payload -> vm.saveNotice(editing?.id, payload) { showForm = false } },
        )
    }

    if (deleteTarget != null) {
        val target = deleteTarget!!
        var confirmed by remember(target.id) { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Remove Notice") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("\"${target.title}\" will be deleted permanently.")
                    ConfirmCheckboxRow(confirmed, { confirmed = it }, "Confirm notice removal.")
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.deleteNotice(target.id)
                        deleteTarget = null
                    },
                    enabled = !state.busy && confirmed,
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                ) { Text("Delete") }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("Cancel") } },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NoticeFormSheet(
    existing: NoticeRow?,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (com.unistay.desk.data.model.NoticeUpsertPayload) -> Unit,
) {
    var title by remember(existing) { mutableStateOf(existing?.title.orEmpty()) }
    var body by remember(existing) { mutableStateOf(existing?.body.orEmpty()) }
    var pinned by remember(existing) { mutableStateOf(existing?.pinned ?: false) }
    var isPublic by remember(existing) { mutableStateOf(existing?.isPublic ?: false) }
    var privacyAck by remember(existing) { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(if (existing == null) "New Notice" else "Edit Notice", style = MaterialTheme.typography.headlineMedium)
            localError?.let { MessageBanner(it, isError = true) }

            OutlinedTextField(title, { title = it }, label = { Text("Title (max 150 chars)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(body, { body = it }, label = { Text("Notice message") }, minLines = 4, modifier = Modifier.fillMaxWidth())

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Pin to top of board", style = MaterialTheme.typography.bodyLarge)
                Switch(checked = pinned, onCheckedChange = { pinned = it })
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Publish publicly on website", style = MaterialTheme.typography.bodyLarge)
                Switch(checked = isPublic, onCheckedChange = {
                    isPublic = it
                    if (!it) privacyAck = false
                })
            }

            if (isPublic) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.tertiaryContainer,
                ) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            Validation.PUBLIC_NOTICE_PRIVACY_WARNING,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onTertiaryContainer,
                        )
                        ConfirmCheckboxRow(
                            checked = privacyAck,
                            onCheckedChange = { privacyAck = it },
                            label = "I confirm this public notice contains no personal or payment data.",
                        )
                    }
                }
            }

            Button(
                onClick = {
                    val result = Validation.validateNotice(title, body, pinned, isPublic, privacyAck)
                    result.onSuccess {
                        localError = null
                        onSave(it)
                    }.onFailure { localError = it.message }
                },
                enabled = !busy,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            ) {
                Text("Save notice")
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
