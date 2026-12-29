import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { signedPhotoUrls } from "@/lib/photos";
import { fmtDate, fmtDateTime, label } from "@/lib/format";
import { isUuid } from "@/lib/form";
import type { Activity, DailyReport, Equipment } from "@/lib/types";
import { Badge, Card, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { PrintButton } from "@/components/print-button";

export const metadata: Metadata = { title: "Daily site report" };

export default async function DailyReportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { submitted } = await searchParams;

  const supabase = await db();
  const { data } = await supabase.from("daily_reports_view").select("*").eq("id", id).maybeSingle();
  const r = data as DailyReport | null;
  if (!r) notFound();

  const [photos, { data: linkedActs }, { data: linkedEq }] = await Promise.all([
    signedPhotoUrls(supabase, r.photo_paths),
    r.activity_ids.length
      ? supabase.from("activities_view").select("id, name, status, progress_pct").in("id", r.activity_ids)
      : Promise.resolve({ data: [] }),
    r.equipment_ids.length
      ? supabase.from("equipment_view").select("id, name, asset_code, status").in("id", r.equipment_ids)
      : Promise.resolve({ data: [] }),
  ]);

  const activities = (linkedActs as Pick<Activity, "id" | "name" | "status" | "progress_pct">[] | null) ?? [];
  const equipment = (linkedEq as Pick<Equipment, "id" | "name" | "asset_code" | "status">[] | null) ?? [];
  const tz = ctx.project.timezone;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Site report · ${fmtDate(r.report_date)}`}
        subtitle={<Link href="/reports" className="no-print underline underline-offset-4">Back to daily reports</Link>}
        actions={<PrintButton label="Print / Save PDF" />}
      />

      {submitted === "1" ? (
        <Notice kind="success">
          <strong>Daily site report saved and synchronized.</strong> The project manager can now review this record.
        </Notice>
      ) : null}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <p className="font-semibold text-lg">{ctx.project.name}</p>
            <p className="text-sm text-ink-soft">
              Recorded by {r.author_name ?? "Staff"} on {fmtDateTime(r.created_at, tz)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="info">{label(r.weather)}{r.temperature_c !== null ? ` · ${r.temperature_c}°C` : ""}</Badge>
            <Badge tone="neutral">{r.workers_on_site} workers on site</Badge>
          </div>
        </div>

        <dl className="space-y-4">
          {r.site_conditions ? (
            <div>
              <dt className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Site conditions</dt>
              <dd className="mt-1 whitespace-pre-line">{r.site_conditions}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Work completed</dt>
            <dd className="mt-1 whitespace-pre-line">{r.work_completed}</dd>
          </div>
          {r.equipment_summary ? (
            <div>
              <dt className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Equipment summary</dt>
              <dd className="mt-1 whitespace-pre-line">{r.equipment_summary}</dd>
            </div>
          ) : null}
          {r.issues_delays ? (
            <div className="rounded-lg border border-wait/40 bg-wait-tint/60 p-3">
              <dt className="text-sm font-semibold uppercase tracking-wide text-wait">Problems &amp; delays</dt>
              <dd className="mt-1 whitespace-pre-line">{r.issues_delays}</dd>
            </div>
          ) : null}
          {r.safety_observations ? (
            <div>
              <dt className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Safety observations</dt>
              <dd className="mt-1 whitespace-pre-line">{r.safety_observations}</dd>
            </div>
          ) : null}
          {r.notes ? (
            <div>
              <dt className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Additional notes</dt>
              <dd className="mt-1 whitespace-pre-line">{r.notes}</dd>
            </div>
          ) : null}
        </dl>
      </Card>

      {activities.length > 0 || equipment.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {activities.length > 0 ? (
            <Card>
              <SectionTitle>Activities worked on</SectionTitle>
              <ul className="divide-y divide-line">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                    <Link href={`/activities/${a.id}`} className="font-semibold underline-offset-4 hover:underline">
                      {a.name}
                    </Link>
                    <span className="text-sm text-ink-soft">{a.progress_pct}% · {label(a.status)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {equipment.length > 0 ? (
            <Card>
              <SectionTitle>Equipment used</SectionTitle>
              <ul className="divide-y divide-line">
                {equipment.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <Link href={`/equipment/${e.id}`} className="font-semibold underline-offset-4 hover:underline">
                      {e.name}
                    </Link>
                    <Badge tone="neutral">{e.asset_code}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      ) : null}

      {r.photo_paths.length > 0 ? (
        <Card>
          <SectionTitle>Supporting photos ({r.photo_paths.length})</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {r.photo_paths.map((p, idx) =>
              photos[p] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={p}
                  src={photos[p]}
                  alt={`Daily site photo ${idx + 1}`}
                  className="max-h-72 w-full rounded-lg border border-ink/20 object-cover"
                />
              ) : null,
            )}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
