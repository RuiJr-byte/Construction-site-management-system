import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDate, fmtDateTime, label } from "@/lib/format";
import type { DailyReport } from "@/lib/types";
import { Badge, Card, Empty, IconDot, LinkButton, PageHeader, btn, inputCls } from "@/components/ui";
import { FileText } from "lucide-react";

export const metadata: Metadata = { title: "Daily site reports" };

type SP = Promise<{ from?: string; to?: string; q?: string }>;

export default async function DailyReportsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const sp = await searchParams;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : "";
  const q = (sp.q ?? "").trim().toLowerCase();

  const supabase = await db();
  let query = supabase
    .from("daily_reports_view")
    .select("*")
    .order("report_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(90);
  if (from) query = query.gte("report_date", from);
  if (to) query = query.lte("report_date", to);

  const { data } = await query;
  const all = (data as DailyReport[] | null) ?? [];
  const reports = all.filter(
    (r) =>
      !q ||
      r.work_completed.toLowerCase().includes(q) ||
      (r.author_name ?? "").toLowerCase().includes(q) ||
      (r.issues_delays ?? "").toLowerCase().includes(q) ||
      (r.site_conditions ?? "").toLowerCase().includes(q),
  );
  const tz = ctx.project.timezone;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Daily site reports"
        subtitle="Daily log of site conditions, work completed, workforce, equipment used and observations."
        actions={
          <>
            <a href="/api/export?type=daily_reports" className={btn.ghost}>Export CSV</a>
            <LinkButton href="/reports/new" variant="primary">New daily report</LinkButton>
          </>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <div>
          <label htmlFor="from" className="mb-1 block font-semibold">From</label>
          <input id="from" name="from" type="date" defaultValue={from} className={inputCls} />
        </div>
        <div>
          <label htmlFor="to" className="mb-1 block font-semibold">To</label>
          <input id="to" name="to" type="date" defaultValue={to} className={inputCls} />
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="q" className="mb-1 block font-semibold">Search work, author or delay</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="e.g. slab, crane, rain" className={inputCls} />
        </div>
        <button className={btn.dark}>Filter</button>
        {from || to || q ? <Link href="/reports" className={btn.ghost}>Reset</Link> : null}
      </form>

      {reports.length === 0 ? (
        <Empty
          title={all.length || from || to || q ? "No daily reports match" : "No daily site reports yet"}
          action={<LinkButton href="/reports/new" variant="primary">Submit today&apos;s site report</LinkButton>}
        >
          Engineers and managers record daily site conditions, work completed, workforce and photos here.
        </Empty>
      ) : (
        <div className="grid gap-3">
          {reports.map((r) => (
            <Card key={r.id}>
              <Link href={`/reports/${r.id}`} className="-m-2 flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-concrete/50">
                <IconDot tone={r.issues_delays ? "wait" : "steel"}><FileText /></IconDot>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-lg">{fmtDate(r.report_date)}</span>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="info">{label(r.weather)}{r.temperature_c !== null ? ` · ${r.temperature_c}°C` : ""}</Badge>
                      <Badge tone="neutral">{r.workers_on_site} on site</Badge>
                      {r.photo_paths.length > 0 ? <Badge tone="go">{r.photo_paths.length} photo{r.photo_paths.length === 1 ? "" : "s"}</Badge> : null}
                      {r.issues_delays ? <Badge tone="wait">Delays noted</Badge> : null}
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2">{r.work_completed}</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    Submitted by {r.author_name ?? "Staff"} · {fmtDateTime(r.created_at, tz)}
                  </p>
                </div>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
