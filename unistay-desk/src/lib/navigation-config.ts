import type { StaffRole } from "@/types/domain";

export type NavIconKey =
  | "dashboard"
  | "residents"
  | "rooms"
  | "tenancies"
  | "vacate"
  | "rent"
  | "notices"
  | "reports"
  | "rules"
  | "staff"
  | "settings"
  | "account";

export interface StaffNavItem {
  readonly href: string;
  readonly iconKey: NavIconKey;
  readonly labels: Readonly<Record<StaffRole, string>>;
}

export const ROLE_DISPLAY_LABELS: Readonly<Record<StaffRole, string>> = {
  admin: "Owner",
  warden: "Warden",
};

/**
 * Single source of truth for Owner (`admin`) and Warden (`warden`) navigation.
 * Both roles have full functional parity across all 12 routes with distinct labels.
 */
export const STAFF_NAV_ITEMS: readonly StaffNavItem[] = [
  {
    href: "/desk",
    iconKey: "dashboard",
    labels: { admin: "Dashboard", warden: "Shift Desk" },
  },
  {
    href: "/residents",
    iconKey: "residents",
    labels: { admin: "Tenant Directory", warden: "Resident List" },
  },
  {
    href: "/rooms",
    iconKey: "rooms",
    labels: { admin: "Rooms & Capacity", warden: "Floor & Bed Grid" },
  },
  {
    href: "/tenancies",
    iconKey: "tenancies",
    labels: { admin: "Occupancy Ledger", warden: "Bed Assignments" },
  },
  {
    href: "/vacate",
    iconKey: "vacate",
    labels: { admin: "Vacate Pipeline", warden: "Move-Out Desk" },
  },
  {
    href: "/rent",
    iconKey: "rent",
    labels: { admin: "Billing & Voids", warden: "Collections" },
  },
  {
    href: "/notices",
    iconKey: "notices",
    labels: { admin: "Property Notices", warden: "Announcements" },
  },
  {
    href: "/reports",
    iconKey: "reports",
    labels: { admin: "Financial Reports", warden: "Floor Summary" },
  },
  {
    href: "/rules",
    iconKey: "rules",
    labels: { admin: "House Rules", warden: "PG Guidelines" },
  },
  {
    href: "/staff",
    iconKey: "staff",
    labels: { admin: "Staff Management", warden: "Team Access" },
  },
  {
    href: "/settings",
    iconKey: "settings",
    labels: { admin: "Property Settings", warden: "PG Preferences" },
  },
  {
    href: "/account",
    iconKey: "account",
    labels: { admin: "Owner Account", warden: "Warden Profile" },
  },
] as const;

export function getNavItemsForRole(role: string) {
  const normalized: StaffRole = role === "admin" ? "admin" : "warden";
  return STAFF_NAV_ITEMS.map((item) => ({
    href: item.href,
    iconKey: item.iconKey,
    label: item.labels[normalized],
  }));
}

export function getNavLabel(href: string, role: string): string {
  const normalized: StaffRole = role === "admin" ? "admin" : "warden";
  const match = STAFF_NAV_ITEMS.find((item) => item.href === href);
  if (!match) return href;
  return match.labels[normalized];
}

export function getRoleLabel(role: string): string {
  return role === "admin"
    ? ROLE_DISPLAY_LABELS.admin
    : ROLE_DISPLAY_LABELS.warden;
}
