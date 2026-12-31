import { CalendarDays, Clock, CreditCard, Footprints, LayoutDashboard, Settings, Users, type LucideIcon } from "lucide-react";
import { seesAllClients } from "@/lib/roles";
import type { UserRole } from "@/lib/schemas";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Number shown next to the item */
  badge?: "approvals" | "reviews";
}

const today: NavItem = { to: "/admin/dashboard", label: "Today", icon: LayoutDashboard };
const calendar: NavItem = { to: "/admin/calendar", label: "Calendar", icon: CalendarDays };
const bookings: NavItem = { to: "/admin/bookings", label: "Bookings", icon: Clock, badge: "approvals" };
const clients: NavItem = { to: "/admin/customers", label: "Clients", icon: Users };
const payments: NavItem = { to: "/admin/payments", label: "Payments", icon: CreditCard, badge: "reviews" };
export const walkIns: NavItem = { to: "/admin/walk-ins", label: "Walk-ins", icon: Footprints };
const settings: NavItem = { to: "/admin/settings", label: "Settings", icon: Settings };

/** Stock, commission and reports join this list when they are built. */
export function sideItems(role: UserRole): NavItem[] {
  if (role === "OWNER") return [today, calendar, bookings, clients, payments, walkIns, settings];
  return role === "RECEPTIONIST"
    ? [today, calendar, bookings, clients, walkIns, settings]
    : [{ ...today, label: "My day" }, calendar, bookings, { ...clients, label: "My clients" }, walkIns, settings];
}

/** Phone bar, either side of Walk-in. "More" is always last. */
export function barItems(role: UserRole): NavItem[] {
  return [seesAllClients(role) ? today : { ...today, label: "My day" }, calendar, bookings];
}

/** What the phone bar leaves out. */
export function moreItems(role: UserRole): NavItem[] {
  const inBar = new Set([walkIns, ...barItems(role)].map((i) => i.to));
  return sideItems(role).filter((i) => !inBar.has(i.to));
}
