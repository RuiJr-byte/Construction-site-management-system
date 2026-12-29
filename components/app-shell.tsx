import Link from "next/link";
import type { ReactNode } from "react";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { navFor, roleLabel, roleLabelPt } from "@/lib/nav";
import { NavLinks } from "@/components/nav-links";
import { OfflineBar } from "@/components/offline-bar";
import { RealtimeAlerts } from "@/components/realtime-alerts";
import { signOut } from "@/app/actions-auth";
import { HardHat, LogOut, Palette } from "lucide-react";

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export async function AppShell({ children }: { children: ReactNode }) {
  const ctx = await getCtx();
  const lang = ctx.profile.preferred_language === "pt" ? "pt" : "en";
  const rLabel = lang === "pt" ? roleLabelPt[ctx.role] : roleLabel[ctx.role];
  const signOutText = lang === "pt" ? "Sair" : "Sign out";
  const supabase = await db();
  const { data: unreadRows } = await supabase
    .from("notifications").select("id").eq("is_read", false).limit(100);
  const unread = unreadRows?.length ?? 0;

  return (
    <div className="min-h-screen">
      <header className="no-print hivis-stripe sticky top-0 z-(--z-sticky) bg-steel text-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pb-3.5 pt-3">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-3 rounded-lg">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-hivis text-ink" aria-hidden>
              <HardHat className="size-5" strokeWidth={2.2} />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-xl uppercase leading-none tracking-wide">
                <span className="font-semibold opacity-85">Site</span> <span className="font-bold">Manager</span>
              </span>
              <span className="mt-0.5 block truncate text-sm text-white/80">{ctx.project.name}</span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/appearance"
              aria-label="Appearance"
              className="grid size-11 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white md:hidden"
            >
              <Palette className="size-5" aria-hidden />
            </Link>
            <Link href="/profile" className="flex min-w-0 items-center gap-2.5 rounded-full py-1 pl-1 pr-1 transition-colors hover:bg-white/10 sm:pr-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 font-display text-lg font-bold ring-2 ring-white/30" aria-hidden>
                {initials(ctx.profile.full_name)}
              </span>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-[10rem] truncate font-semibold leading-tight">{ctx.profile.full_name}</span>
                <span className="block text-sm leading-tight text-white/80">{rLabel}</span>
              </span>
              <span className="sr-only sm:hidden">{ctx.profile.full_name}, {rLabel}</span>
            </Link>
            <form action={signOut}>
              <button
                className="flex min-h-11 items-center gap-2 rounded-full border border-white/40 px-3 font-semibold transition-colors hover:bg-white/10"
                aria-label={signOutText}
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">{signOutText}</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <RealtimeAlerts userId={ctx.userId} staff={isStaff(ctx.role)} />
      <OfflineBar />
      <div className="mx-auto w-full max-w-6xl md:grid md:grid-cols-[14rem_1fr] md:gap-8 md:px-4 md:pt-7">
        <aside className="md:sticky md:top-24 md:self-start">
          <NavLinks items={navFor(ctx.role, lang)} unread={unread} />
        </aside>
        <main className="min-w-0 px-4 pb-28 pt-6 md:px-0 md:pb-12 md:pt-0">{children}</main>
      </div>
    </div>
  );
}

export function ShellFallback() {
  return (
    <div className="mx-auto min-h-screen max-w-6xl">
      <div className="hivis-stripe h-16 bg-steel" />
      <p className="p-6 text-ink-soft" role="status">Loading…</p>
    </div>
  );
}
