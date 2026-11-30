import type { DeviceStatus } from "@/lib/fleet-types";

export const titles: Record<string, [string, string]> = {
  overview: ["Overview", "Fleet health and machines ready to control."],
  devices: ["My devices", "Every laptop running the Hudl agent. Search, filter, connect."],
  session: ["Remote screen", "Control the selected machine — stream and files."],
  installers: [
    "Installers",
    "Your Full, Remote, Portable, and Lite links — with limits and AV notes.",
  ],
  team: ["Team", "Create teammate accounts and copy their one-file install links."],
  alerts: ["Alerts", "Missed check-ins, battery, disk, and session events."],
  activity: ["Activity logs", "Sessions, agent signals, and file activity."],
};

export const navItems = [
  { id: "overview", label: "Overview", icon: "overview", href: "/" },
  { id: "devices", label: "My devices", icon: "devices", href: "/devices" },
  { id: "session", label: "Remote screen", icon: "monitor", href: "/session" },
  { id: "installers", label: "Installers", icon: "download", href: "/installers" },
  { id: "team", label: "Team", icon: "users", href: "/team", adminOnly: true },
  { id: "alerts", label: "Alerts", icon: "bell", href: "/alerts" },
  { id: "activity", label: "Activity logs", icon: "activity", href: "/activity" },
] as const;

export type NavItem = (typeof navItems)[number];

export const streamModes = ["Auto", "High", "Medium", "Low"] as const;
export const VAULT_PAGE = 12;

export function statusLabel(s: DeviceStatus) {
  if (s === "online") return "Online";
  if (s === "stale") return "Needs attention";
  return "Offline";
}

export function navIdFromPath(pathname: string): string {
  if (pathname === "/" || pathname === "") return "overview";
  if (pathname.startsWith("/session")) return "session";
  if (pathname.startsWith("/devices")) return "devices";
  if (pathname.startsWith("/installers")) return "installers";
  if (pathname.startsWith("/team")) return "team";
  if (pathname.startsWith("/alerts")) return "alerts";
  if (pathname.startsWith("/activity")) return "activity";
  return "overview";
}

export function visibleNavItems(superAdmin: boolean): NavItem[] {
  return navItems.filter((n) => !("adminOnly" in n && n.adminOnly) || superAdmin);
}
