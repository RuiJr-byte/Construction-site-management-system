import type { Role } from "@/lib/types";

export interface NavItem { href: string; label: string; match?: string }

/** Each role only gets the options it can use (FR-05). */
export function navFor(role: Role): NavItem[] {
  return [...baseNav(role), { href: "/appearance", label: "Appearance" }];
}

function baseNav(role: Role): NavItem[] {
  if (role === "worker") {
    return [
      { href: "/dashboard", label: "Home" },
      { href: "/attendance/scan", label: "Scan QR" },
      { href: "/attendance", label: "My attendance" },
      { href: "/safety", label: "Safety" },
      { href: "/notifications", label: "Alerts" },
    ];
  }
  const staff: NavItem[] = [
    { href: "/dashboard", label: "Home" },
    { href: "/project", label: "Project" },
    { href: "/activities", label: "Activities" },
    { href: "/attendance", label: "Attendance" },
    { href: "/safety", label: "Safety" },
    { href: "/notifications", label: "Alerts" },
  ];
  if (role === "manager") staff.push({ href: "/admin", label: "Admin" });
  return staff;
}
export const roleLabel: Record<Role, string> = {
  worker: "Construction worker",
  engineer: "Site engineer",
  manager: "Project manager",
};
