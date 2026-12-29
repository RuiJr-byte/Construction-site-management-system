import type { Language, Role } from "@/lib/types";

export interface NavItem { href: string; label: string; match?: string }

const NAV_LABELS: Record<Language, Record<string, string>> = {
  en: {
    home: "Home",
    scan: "Scan QR",
    tasks: "My tasks",
    myAttendance: "My attendance",
    attendance: "Attendance",
    project: "Project",
    activities: "Activities",
    equipment: "Equipment",
    reports: "Daily reports",
    safety: "Safety",
    alerts: "Alerts",
    admin: "Admin",
    appearance: "Appearance",
  },
  pt: {
    home: "Início",
    scan: "Ler QR",
    tasks: "Tarefas",
    myAttendance: "Presenças",
    attendance: "Presenças",
    project: "Projeto",
    activities: "Atividades",
    equipment: "Equipamento",
    reports: "Relatórios",
    safety: "Segurança",
    alerts: "Alertas",
    admin: "Admin",
    appearance: "Aparência",
  },
};

/** Each role only gets the options it can use (FR-05). */
export function navFor(role: Role, lang: Language = "en"): NavItem[] {
  const t = NAV_LABELS[lang] ?? NAV_LABELS.en;
  return [...baseNav(role, t), { href: "/appearance", label: t.appearance }];
}

function baseNav(role: Role, t: Record<string, string>): NavItem[] {
  if (role === "worker") {
    return [
      { href: "/dashboard", label: t.home },
      { href: "/attendance/scan", label: t.scan },
      { href: "/tasks", label: t.tasks },
      { href: "/attendance", label: t.myAttendance },
      { href: "/equipment", label: t.equipment },
      { href: "/safety", label: t.safety },
      { href: "/notifications", label: t.alerts },
    ];
  }
  const staff: NavItem[] = [
    { href: "/dashboard", label: t.home },
    { href: "/project", label: t.project },
    { href: "/activities", label: t.activities },
    { href: "/equipment", label: t.equipment },
    { href: "/reports", label: t.reports },
    { href: "/attendance", label: t.attendance },
    { href: "/safety", label: t.safety },
    { href: "/notifications", label: t.alerts },
  ];
  if (role === "manager") staff.push({ href: "/admin", label: t.admin });
  return staff;
}

export const roleLabel: Record<Role, string> = {
  worker: "Construction worker",
  engineer: "Site engineer",
  manager: "Project manager",
};

export const roleLabelPt: Record<Role, string> = {
  worker: "Trabalhador de obra",
  engineer: "Engenheiro de obra",
  manager: "Gestor de projeto",
};
