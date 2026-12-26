package com.unistay.desk.ui.navigation

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.ui.graphics.vector.ImageVector

enum class DeskRoute(
    val path: String,
    val ownerLabel: String,
    val wardenLabel: String,
    val icon: ImageVector,
) {
    DESK("/desk", "Dashboard", "Shift Desk", Icons.Rounded.Dashboard),
    RESIDENTS("/residents", "Tenant Directory", "Resident List", Icons.Rounded.Groups),
    ROOMS("/rooms", "Rooms & Capacity", "Floor & Bed Grid", Icons.Rounded.Bed),
    TENANCIES("/tenancies", "Occupancy Ledger", "Bed Assignments", Icons.Rounded.SwapHoriz),
    VACATE("/vacate", "Vacate Pipeline", "Move-Out Desk", Icons.Rounded.EventBusy),
    RENT("/rent", "Billing & Voids", "Collections", Icons.Rounded.CurrencyRupee),
    NOTICES("/notices", "Property Notices", "Announcements", Icons.Rounded.Campaign),
    REPORTS("/reports", "Financial Reports", "Floor Summary", Icons.Rounded.BarChart),
    RULES("/rules", "House Rules", "PG Guidelines", Icons.Rounded.Gavel),
    STAFF("/staff", "Staff Management", "Team Access", Icons.Rounded.Badge),
    SETTINGS("/settings", "Property Settings", "PG Preferences", Icons.Rounded.Settings),
    ACCOUNT("/account", "Owner Account", "Warden Profile", Icons.Rounded.ManageAccounts),
}

data class DrawerNavItem(
    val route: DeskRoute,
    val label: String,
    val path: String,
)

/**
 * Single source of truth for Owner vs Warden sidepanel labels.
 * Both roles receive all 12 screens with identical functional parity.
 */
object RoleNavigation {
    fun labelFor(route: DeskRoute, role: String): String =
        if (role == "admin") route.ownerLabel else route.wardenLabel

    fun roleBadge(role: String): String =
        if (role == "admin") "Owner" else "Warden"

    fun itemsFor(role: String): List<DrawerNavItem> =
        DeskRoute.entries.map { route ->
            DrawerNavItem(
                route = route,
                label = labelFor(route, role),
                path = route.path,
            )
        }
}
