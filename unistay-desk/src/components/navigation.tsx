"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  BedDouble,
  ArrowRightLeft,
  CalendarDays,
  IndianRupee,
  Bell,
  BarChart3,
  BookOpenText,
  ShieldCheck,
  Settings,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { getNavItemsForRole, type NavIconKey } from "@/lib/navigation-config";
import type { StaffRole } from "@/types/domain";

const ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  residents: Users,
  rooms: BedDouble,
  tenancies: ArrowRightLeft,
  vacate: CalendarDays,
  rent: IndianRupee,
  notices: Bell,
  reports: BarChart3,
  rules: BookOpenText,
  staff: ShieldCheck,
  settings: Settings,
  account: UserRound,
};

export function Navigation({ role }: { role: StaffRole | string }) {
  const path = usePathname();
  const items = getNavItemsForRole(role);
  return (
    <nav className="navigation" aria-label="Main navigation">
      {items.map(({ href, label, iconKey }) => {
        const Icon = ICONS[iconKey];
        const selected = path === href || path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={`nav-link ${selected ? "selected" : ""}`}
            aria-current={selected ? "page" : undefined}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
