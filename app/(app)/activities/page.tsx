import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDate, label, todayIn } from "@/lib/format";
import type { Activity } from "@/lib/types";
import { ActivityBadge, Badge, Card, Empty, LinkButton, PageHeader, ProgressBar, btn, inputCls } from "@/components/ui";

export const metadata: Metadata = { title: "Activities" };

const STATUSES = ["pending", "in_progress", "delayed", "completed"];

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const { q = "", status = "" } = await searchParams;
  const supabase = await db();
  const { data } = await supabase.from("activities_view").select("*").order("planned_end", { ascending: true, nullsFirst: false });
  const today = todayIn(ctx.project.timezone);
  let rows = (data as Activity[] | null) ?? [];
  const total = rows.length;
  const needle = q.trim().toLowerCase();
  if (needle) {
    rows = rows.filter((a) =>
      [a.name, a.site_area, a.engineer_name, a.description].some((v) => v?.toLowerCase().includes(needle)));
  }
  if (STATUSES.includes(status)) rows = rows.filter((a) => a.status === status);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Activities"
        subtitle="Open an activity to update its progress."
        actions={<>
          <a href="/api/export?type=activities" className={btn.ghost}>Export CSV</a>
          <LinkButton href="/tasks">Worker tasks</LinkButton>
          <LinkButton href="/activities/new" variant="primary">Add activity</LinkButton>
        </>}
      />

      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <div className="min-w-0 flex-1 basis-56">
          <label htmlFor="q" className="mb-1 block font-semibold">Search</label>
          <input id="q" name="q" defaultValue={q} placeholder="Name, area or engineer" className={inputCls} />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block font-semibold">Status</label>
          <select id="status" name="status" defaultValue={status} className={inputCls}>
            <option value="">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </div>
        <button className={btn.dark}>Filter</button>
        {q || status ? <Link href="/activities" className={btn.ghost}>Clear</Link> : null}
      </form>

      {rows.length === 0 ? (
        <Empty
          title={total === 0 ? "No activities yet" : "No activity matches"}
          action={total === 0 ? <LinkButton href="/activities/new" variant="primary">Add the first activity</LinkButton> : undefined}
        >
          {total === 0 ? "Add the construction activities to start tracking progress." : "Try a different search or clear the filters."}
        </Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((a) => {
            const overdue = a.status !== "completed" && a.planned_end && a.planned_end < today;
            return (
              <li key={a.id}>
                <Card urgent={a.status === "delayed"}>
                  <Link href={`/activities/${a.id}`} className="block">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="font-display text-xl font-bold">{a.name}</h2>
                      <div className="flex flex-wrap gap-2">
                        {a.is_milestone ? <Badge tone="dark">Milestone</Badge> : null}
                        {overdue ? <Badge tone="wait">Past planned end</Badge> : null}
                        <ActivityBadge status={a.status} />
                      </div>
                    </div>
                    <p className="mt-1 text-ink-soft">
                      {a.site_area ? `${a.site_area} · ` : ""}{a.engineer_name ? `${a.engineer_name} · ` : "No engineer assigned · "}
                      {fmtDate(a.planned_start)} to {fmtDate(a.planned_end)}
                    </p>
                    {a.status === "delayed" && a.delay_reason ? <p className="mt-1 font-semibold text-signal">Delay: {a.delay_reason}</p> : null}
                    <div className="mt-3"><ProgressBar value={a.progress_pct} tone={a.status === "delayed" ? "signal" : a.status === "completed" ? "go" : "ink"} /></div>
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
