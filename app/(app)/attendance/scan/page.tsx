import type { Metadata } from "next";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtTime, todayIn } from "@/lib/format";
import type { AttendanceRow } from "@/lib/types";
import { Card, PageHeader, SyncBadge } from "@/components/ui";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scan QR code" };

export default async function ScanPage() {
  const ctx = await getCtx();
  const tz = ctx.project.timezone;
  const supabase = await db();
  const { data } = await supabase
    .from("attendance_view").select("*").eq("user_id", ctx.userId)
    .order("event_time", { ascending: false }).limit(1);
  const last = (data as AttendanceRow[] | null)?.[0];
  const today = todayIn(tz);
  const lastToday = last && new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(last.event_time)) === today;
  const onSite = !!lastToday && last!.event_type === "check_in";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title="Scan QR code" subtitle="Scan the site code when you arrive and when you leave." />
      <Card>
        <p className="font-semibold">Your status today</p>
        {lastToday ? (
          <p className="mt-1 flex flex-wrap items-center gap-2">
            {onSite ? "On site" : "Checked out"} since {fmtTime(last!.event_time, tz)} <SyncBadge status={last!.sync_status} />
          </p>
        ) : (
          <p className="mt-1 text-ink-soft">Not checked in yet today.</p>
        )}
      </Card>
      <Card>
        <Scanner suggested={onSite ? "check_out" : "check_in"} timezone={tz} />
      </Card>
    </div>
  );
}
