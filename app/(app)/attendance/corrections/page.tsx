import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDay, fmtTime, label } from "@/lib/format";
import type { Correction } from "@/lib/types";
import { Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { CorrectionList } from "@/components/correction-list";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Attendance corrections" };

export default async function CorrectionsPage() {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/attendance");
  const tz = ctx.project.timezone;
  const supabase = await db();
  const { data } = await supabase.from("corrections_view").select("*").order("created_at", { ascending: false }).limit(100);
  const all = (data as Correction[] | null) ?? [];
  const pending = all.filter((c) => c.status === "pending");
  const reviewed = all.filter((c) => c.status !== "pending");
  const manager = ctx.role === "manager";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance corrections"
        subtitle={<Link href="/attendance" className="underline underline-offset-4">Back to the daily list</Link>}
      />
      <Card>
        <SectionTitle>Waiting for review ({pending.length})</SectionTitle>
        {pending.length === 0 ? (
          <p className="text-ink-soft">No corrections are waiting.</p>
        ) : (
          <ul className="divide-y-2 divide-ink/10">
            {pending.map((c) => (
              <li key={c.id} className="py-3">
                <p className="font-semibold">
                  {c.subject_name ?? "Unknown"} · {label(c.requested_event)} · {fmtDay(c.requested_time, tz)} {fmtTime(c.requested_time, tz)}
                </p>
                <p>{c.reason}</p>
                <p className="text-sm text-ink-soft">Requested by {c.requested_by_name ?? "unknown"}</p>
                {manager ? <div className="mt-3"><ReviewForm id={c.id} /></div> : <p className="mt-1 text-sm text-ink-soft">A project manager will review this.</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <SectionTitle>Reviewed</SectionTitle>
        {reviewed.length === 0 ? <Empty title="Nothing reviewed yet" /> : <CorrectionList items={reviewed} tz={tz} />}
      </Card>
    </div>
  );
}
