import Link from "next/link";
import type { ReactNode } from "react";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { navFor, roleLabel } from "@/lib/nav";
import { NavLinks } from "@/components/nav-links";
import { signOut } from "@/app/actions-auth";

export async function AppShell({ children }: { children: ReactNode }) {
  const ctx = await getCtx();
  const supabase = await db();
  const { data: unreadRows } = await supabase
    .from("notifications").select("id").eq("is_read", false).limit(100);
  const unread = unreadRows?.length ?? 0;

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl">
      <header className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-ink bg-ink px-4 py-3 text-white shadow-sm">
        <Link href="/dashboard" className="min-w-0">
          <span className="block font-display text-xl font-bold leading-none tracking-wide">Site Manager</span>
          <span className="block truncate text-sm text-paper/75">{ctx.project.name}</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/profile" className="min-w-0 rounded-md px-2 py-1 text-right hover:bg-ink-soft">
            <span className="block max-w-[10rem] truncate font-semibold leading-tight">{ctx.profile.full_name}</span>
            <span className="block text-sm leading-tight text-paper/75">{roleLabel[ctx.role]}</span>
          </Link>
          <form action={signOut}>
            <button className="min-h-11 rounded-md border border-white/50 px-3 font-semibold hover:bg-ink-soft">Sign out</button>
          </form>
        </div>
      </header>
      <div className="md:grid md:grid-cols-[13rem_1fr] md:gap-6 md:px-4 md:pt-5">
        <aside className="md:sticky md:top-20 md:self-start">
          <NavLinks items={navFor(ctx.role)} unread={unread} />
        </aside>
        <main className="min-w-0 px-4 pb-28 pt-5 md:px-0 md:pb-10 md:pt-0">{children}</main>
      </div>
    </div>
  );
}

export function ShellFallback() {
  return (
    <div className="mx-auto min-h-screen max-w-6xl">
      <div className="h-14 bg-ink" />
      <p className="p-6 text-ink-soft" role="status">Loading…</p>
    </div>
  );
}
