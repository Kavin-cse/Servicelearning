package com.unistay.desk.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.unistay.desk.ui.components.BrandMark
import com.unistay.desk.ui.components.MessageBanner
import com.unistay.desk.ui.components.PillTone
import com.unistay.desk.ui.components.StatusPill
import com.unistay.desk.ui.navigation.DeskRoute
import com.unistay.desk.ui.navigation.RoleNavigation
import com.unistay.desk.ui.state.AppUiState
import com.unistay.desk.ui.state.AppViewModel
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WorkspaceShell(
    state: AppUiState,
    vm: AppViewModel,
) {
    val profile = state.profile ?: return
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val navItems = RoleNavigation.itemsFor(profile.role)
    val currentTitle = RoleNavigation.labelFor(state.activeRoute, profile.role)
    val roleBadge = RoleNavigation.roleBadge(profile.role)

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(modifier = Modifier.widthIn(max = 310.dp)) {
                Column(
                    modifier = Modifier
                        .fillMaxHeight()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        BrandMark(size = 40.dp)
                        Column {
                            Text("UniStay Desk", style = MaterialTheme.typography.titleLarge)
                            Text(
                                "${profile.displayName} · $roleBadge",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    Text(
                        "WORKSPACE",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(start = 16.dp, top = 12.dp, bottom = 4.dp),
                    )

                    navItems.forEach { item ->
                        NavigationDrawerItem(
                            icon = { Icon(item.route.icon, contentDescription = null) },
                            label = { Text(item.label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            selected = state.activeRoute == item.route,
                            onClick = {
                                scope.launch { drawerState.close() }
                                vm.navigateTo(item.route)
                            },
                            modifier = Modifier.heightIn(min = 48.dp),
                        )
                    }

                    Spacer(Modifier.height(12.dp))
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            Icons.Rounded.LocationOn,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(16.dp),
                        )
                        Column {
                            Text("Unistay Boys PG", style = MaterialTheme.typography.labelLarge)
                            Text(
                                "Kanmanike, Bengaluru",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            Icons.Rounded.Shield,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            "Full staff parity · AAL=${profile.aal.uppercase()}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    NavigationDrawerItem(
                        icon = { Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null) },
                        label = { Text("Sign out") },
                        selected = false,
                        onClick = {
                            scope.launch { drawerState.close() }
                            vm.signOut()
                        },
                        modifier = Modifier.heightIn(min = 48.dp),
                    )
                }
            }
        },
    ) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Text(currentTitle, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    },
                    navigationIcon = {
                        IconButton(
                            onClick = { scope.launch { drawerState.open() } },
                            modifier = Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp),
                        ) {
                            Icon(Icons.Rounded.Menu, contentDescription = "Open navigation drawer")
                        }
                    },
                    actions = {
                        StatusPill(
                            text = roleBadge,
                            tone = if (profile.isOwner) PillTone.SUCCESS else PillTone.WARNING,
                            modifier = Modifier.padding(end = 4.dp),
                        )
                        IconButton(
                            onClick = { vm.refreshCurrentRoute() },
                            enabled = !state.busy,
                            modifier = Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp),
                        ) {
                            Icon(Icons.Rounded.Refresh, contentDescription = "Refresh")
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.surface,
                        titleContentColor = MaterialTheme.colorScheme.onSurface,
                    ),
                )
            },
            containerColor = MaterialTheme.colorScheme.background,
        ) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
            ) {
                if (state.busy) {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                }
                if (!state.feedbackMessage.isNullOrBlank()) {
                    MessageBanner(
                        message = state.feedbackMessage,
                        isError = state.feedbackIsError,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
                Box(modifier = Modifier.weight(1f)) {
                    when (state.activeRoute) {
                        DeskRoute.DESK -> DashboardScreen(state, vm)
                        DeskRoute.RESIDENTS -> ResidentsScreen(state, vm)
                        DeskRoute.ROOMS -> RoomsScreen(state, vm)
                        DeskRoute.TENANCIES -> TenanciesScreen(state, vm)
                        DeskRoute.VACATE -> VacateScreen(state, vm)
                        DeskRoute.RENT -> BillingScreen(state, vm)
                        DeskRoute.NOTICES -> NoticesScreen(state, vm)
                        DeskRoute.REPORTS -> ReportsScreen(state, vm)
                        DeskRoute.RULES -> RulesScreen(state, vm)
                        DeskRoute.STAFF -> StaffScreen(state, vm)
                        DeskRoute.SETTINGS -> SettingsScreen(state, vm)
                        DeskRoute.ACCOUNT -> AccountScreen(state, vm)
                    }
                }
            }
        }
    }
}
