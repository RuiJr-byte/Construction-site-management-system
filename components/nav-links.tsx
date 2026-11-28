"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/nav";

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
      className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-ink bg-ink md:static md:rounded-lg md:border md:border-line md:bg-paper md:p-2 md:shadow-sm"
    >
      <ul className="flex overflow-x-auto md:flex-col md:gap-1 md:overflow-visible">
        {items.map((item) => {
          const on = item.href === best;
          return (
            <li key={item.href} className="min-w-[5.5rem] flex-1 md:min-w-0">
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center gap-2 px-2 text-center text-[0.95rem] font-semibold leading-tight md:min-h-12 md:justify-start md:rounded-md md:px-3 md:text-base ${
                  on
                    ? "bg-hivis text-white"
                    : "text-paper hover:bg-ink-soft md:text-ink md:hover:bg-concrete"
                }`}
              >
                {item.label}
                {item.href === "/notifications" && unread > 0 ? (
                  <span className="rounded-full bg-signal px-2 text-sm font-bold text-white" aria-label={`${unread} unread`}>
                    {unread > 99 ? "99+" : unread}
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
