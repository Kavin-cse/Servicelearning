package com.unistay.desk

import com.unistay.desk.ui.navigation.DeskRoute
import com.unistay.desk.ui.navigation.RoleNavigation
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class RoleNavigationTest {

    @Test
    fun bothRolesHaveAllTwelveRoutesWithExactLabels() {
        val ownerItems = RoleNavigation.itemsFor("admin")
        val wardenItems = RoleNavigation.itemsFor("warden")

        assertEquals(12, ownerItems.size)
        assertEquals(12, wardenItems.size)
        assertEquals(ownerItems.map { it.route }, wardenItems.map { it.route })
        assertEquals(ownerItems.map { it.path }, wardenItems.map { it.path })

        val expected = listOf(
            Triple("/desk", "Dashboard", "Shift Desk"),
            Triple("/residents", "Tenant Directory", "Resident List"),
            Triple("/rooms", "Rooms & Capacity", "Floor & Bed Grid"),
            Triple("/tenancies", "Occupancy Ledger", "Bed Assignments"),
            Triple("/vacate", "Vacate Pipeline", "Move-Out Desk"),
            Triple("/rent", "Billing & Voids", "Collections"),
            Triple("/notices", "Property Notices", "Announcements"),
            Triple("/reports", "Financial Reports", "Floor Summary"),
            Triple("/rules", "House Rules", "PG Guidelines"),
            Triple("/staff", "Staff Management", "Team Access"),
            Triple("/settings", "Property Settings", "PG Preferences"),
            Triple("/account", "Owner Account", "Warden Profile"),
        )

        expected.forEachIndexed { idx, (path, ownerLabel, wardenLabel) ->
            assertEquals(path, ownerItems[idx].path)
            assertEquals(ownerLabel, ownerItems[idx].label)
            assertEquals(wardenLabel, wardenItems[idx].label)
            assertNotEquals(
                "Owner and Warden labels must differ for $path",
                ownerItems[idx].label,
                wardenItems[idx].label,
            )
        }
    }

    @Test
    fun roleBadgeMatchesCanonicalNames() {
        assertEquals("Owner", RoleNavigation.roleBadge("admin"))
        assertEquals("Warden", RoleNavigation.roleBadge("warden"))
        assertEquals(12, DeskRoute.entries.size)
    }
}
