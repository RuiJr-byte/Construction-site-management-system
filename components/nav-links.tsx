"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, Building2, CheckSquare, ClipboardCheck, FileText, House, ListChecks, Palette, ScanLine, Settings, ShieldAlert, Wrench,
  type LucideIcon,
} from "lucide-react";
import type { NavItem } from "@/lib/nav";

const icons: Record<string, LucideIcon> = {
  "/dashboard": House,
  "/attendance/scan": ScanLine,
  "/tasks": CheckSquare,
  "/attendance": ClipboardCheck,
  "/project": Building2,
  "/activities": ListChecks,
  "/equipment": Wrench,
  "/reports": FileText,
  "/safety": ShieldAlert,
  "/notifications": Bell,
  "/admin": Settings,
  "/appearance": Palette,
};

export function NavLinks({ items, unread }: { items: NavItem[]; unread: number }) {
  const path = usePathname();
  const active = (href: string) =>
    href === "/dashboard" ? path === href : path === href || path.startsWith(href + "/");
  // the most specific match wins (e.g. /attendance/scan vs /attendance)
  const best = items
    .filter((i) => active(i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav
      aria-label="Main"
      className="no-print fixed inset-x-0 bottom-0 z-(--z-nav) border-t border-steel-deep bg-steel-deep pb-[env(safe-area-inset-bottom)] md:static md:rounded-xl md:border md:border-line md:bg-paper md:p-2 md:pb-2 md:shadow-[0_1px_2px_rgb(16_38_46/0.06)]"
    >
      <ul className="flex snap-x overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
        {items.map((item) => {
          const on = item.href === best;
          const Icon = icons[item.href] ?? House;
          const count = item.href === "/notifications" && unread > 0 ? (unread > 99 ? "99+" : String(unread)) : null;
          // Appearance lives in the top bar on phones, so the bottom bar keeps room for daily tasks.
          const phoneHidden = item.href === "/appearance";
          return (
            <li key={item.href} className={`min-w-[4.5rem] flex-1 snap-start md:min-w-0 ${phoneHidden ? "hidden md:block" : ""}`}>
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={`group flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-center text-[0.8rem] font-semibold leading-tight transition-colors duration-150 md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base ${
                  on
                    ? "text-white md:bg-hivis md:text-ink"
                    : "text-white/80 hover:text-white md:text-ink md:hover:bg-steel-tint/70"
                }`}
              >
                <span
                  className={`relative grid h-7 w-12 place-items-center rounded-full transition-colors duration-150 md:h-auto md:w-auto md:bg-transparent ${
                    on ? "bg-hivis text-ink" : ""
                  }`}
                >
                  <Icon className="size-5" strokeWidth={on ? 2.4 : 2} aria-hidden />
                  {count ? (
                    <span className="absolute -right-1 -top-1.5 min-w-5 rounded-full bg-signal px-1.5 text-xs font-bold leading-5 text-white ring-2 ring-steel-deep md:hidden" aria-hidden>
                      {count}
                    </span>
                  ) : null}
                </span>
                <span>{item.label}</span>
                {count ? (
                  <span className="ml-auto hidden rounded-full bg-signal px-2 text-sm font-bold text-white md:inline" aria-label={`${count} unread`}>
                    {count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
