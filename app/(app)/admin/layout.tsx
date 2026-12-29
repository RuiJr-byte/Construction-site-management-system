import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth";

// Administration is for project managers only. Every action re-checks this on the server.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await getCtx();
  if (ctx.role !== "manager") redirect("/dashboard");
  const tabs = [
    ["/admin", "Users"],
    ["/admin/qr", "QR codes"],
    ["/admin/project", "Project details"],
  ];
  return (
    <div className="space-y-5">
      <nav aria-label="Administration" className="flex flex-wrap gap-2">
        {tabs.map(([href, text]) => (
          <Link key={href} href={href} className="min-h-12 rounded-md border border-ink bg-paper px-4 py-2.5 font-semibold hover:bg-concrete">
            {text}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
