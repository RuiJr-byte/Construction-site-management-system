import type { Metadata } from "next";
import Link from "next/link";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDateTime, label } from "@/lib/format";
import type { SafetyReport } from "@/lib/types";
import {
  Card, Empty, LinkButton, PageHeader, SafetyBadge, SafetyReminder, SeverityBadge, btn, inputCls,
} from "@/components/ui";

export const metadata: Metadata = { title: "Safety reports" };

const STATUSES = ["submitted", "under_review", "action_required", "resolved"];
const SEVERITIES = ["low", "medium", "high", "critical"];
const isUrgent = (r: SafetyReport) => r.status !== "resolved" && (r.severity === "high" || r.severity === "critical");

export default async function SafetyPage({ searchParams }: { searchParams: Promise<{ status?: string; severity?: string; q?: string }> }) {
  const ctx = await getCtx();
  const staff = isStaff(ctx.role);
  const sp = await searchParams;
  const supabase = await db();
  let query = supabase.from("safety_reports_view").select("*").order("created_at", { ascending: false }).limit(200);
  if (!staff) query = query.eq("reporter_id", ctx.userId); // workers only ever see their own (RLS enforces it too)
  const { data } = await query;
  const all = (data as SafetyReport[] | null) ?? [];
  const q = (sp.q ?? "").trim().toLowerCase();
  let rows = all;
  if (STATUSES.includes(sp.status ?? "")) rows = rows.filter((r) => r.status === sp.status);
  if (SEVERITIES.includes(sp.severity ?? "")) rows = rows.filter((r) => r.severity === sp.severity);
  if (q) rows = rows.filter((r) => [r.ref, r.location, r.description, r.reporter_name].some((v) => v?.toLowerCase().includes(q)));
  // urgent first, then newest
  rows = [...rows].sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)));
  const tz = ctx.project.timezone;

  return (
    <div className="space-y-5">
      <PageHeader
        title={staff ? "Safety reports" : "My safety reports"}
        subtitle={staff ? "All reports on this project, urgent ones first." : "Reports you made and where they stand."}
        actions={<>
          {staff ? <a href="/api/export?type=safety" className={btn.ghost}>Export CSV</a> : null}
          <LinkButton href="/safety/new" variant="primary">Report a hazard</LinkButton>
        </>}
      />
      <SafetyReminder />

      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="q" className="mb-1 block font-semibold">Search</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="Reference, place or words" className={inputCls} />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block font-semibold">Status</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""} className={inputCls}>
            <option value="">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </div>
        {staff ? (
          <div>
            <label htmlFor="severity" className="mb-1 block font-semibold">Severity</label>
            <select id="severity" name="severity" defaultValue={sp.severity ?? ""} className={inputCls}>
              <option value="">All</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          </div>
        ) : null}
        <button className={btn.dark}>Filter</button>
        {sp.q || sp.status || sp.severity ? <Link href="/safety" className={btn.ghost}>Clear</Link> : null}
      </form>

      {rows.length === 0 ? (
        <Empty
          title={all.length ? "No report matches" : "No safety reports yet"}
          action={!all.length ? <LinkButton href="/safety/new" variant="primary">Report a hazard</LinkButton> : undefined}
        >
          {all.length ? "Try a different search or clear the filters." : "Reports appear here once someone submits one."}
        </Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card urgent={isUrgent(r)}>
                <Link href={`/safety/${r.id}`} className="block">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="font-display text-xl font-bold">{r.ref} · {label(r.type)}</h2>
                    <div className="flex flex-wrap gap-2"><SeverityBadge severity={r.severity} /><SafetyBadge status={r.status} /></div>
                  </div>
                  <p className="mt-1">{r.description.length > 140 ? r.description.slice(0, 140) + "…" : r.description}</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {r.location} · {fmtDateTime(r.occurred_at, tz)}
                    {staff ? ` · by ${r.reporter_name ?? "unknown"}` : ""}
                    {r.assignee_name ? ` · responsible: ${r.assignee_name}` : ""}
                  </p>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
