import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDateTime } from "@/lib/format";
import type { NotificationRow } from "@/lib/types";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { markAllRead } from "@/app/actions-profile";

export const metadata: Metadata = { title: "Notifications" };

const urgentTypes = new Set(["urgent_safety"]);

export default async function NotificationsPage() {
  const ctx = await getCtx();
  const supabase = await db();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const rows = (data as NotificationRow[] | null) ?? [];
  const unread = rows.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle={unread ? `${unread} unread` : "You are up to date."}
        actions={
          unread ? (
            <ActionForm action={markAllRead} className="flex flex-col gap-2">
              <SubmitButton variant="ghost" pending="Marking…">Mark all as read</SubmitButton>
            </ActionForm>
          ) : null
        }
      />
      {rows.length === 0 ? (
        <Empty title="No notifications yet">
          Urgent safety reports, assignments, deadlines and reports waiting for review will appear here.
        </Empty>
      ) : (
        <ul className="space-y-2">
          {rows.map((n) => {
            const urgent = urgentTypes.has(n.type);
            return (
              <li key={n.id}>
                <Card urgent={urgent} className={n.is_read ? "opacity-80" : "border-ink/40"}>
                  <Link href={`/notifications/open/${n.id}`} className="block">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.is_read ? <Badge tone={urgent ? "signal" : "info"}>New</Badge> : null}
                      <span className="font-semibold">{n.title}</span>
                    </div>
                    {n.body ? <p className="mt-1 text-ink-soft">{n.body}</p> : null}
                    <p className="mt-1 text-sm text-ink-soft">
                      {fmtDateTime(n.created_at, ctx.project.timezone)} · <span className="underline underline-offset-4">Open</span>
                    </p>
                  </Link>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
