import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { getMembers } from "@/lib/data";
import { signedPhotoUrls } from "@/lib/photos";
import { fmtDateTime, label } from "@/lib/format";
import { isUuid } from "@/lib/form";
import type { SafetyAction, SafetyLog, SafetyReport } from "@/lib/types";
import { Badge, Card, Notice, PageHeader, SafetyBadge, SafetyReminder, SectionTitle, SeverityBadge } from "@/components/ui";
import { AddActionForm, CompleteActionForm, ReviewForm } from "./staff-forms";

export const metadata: Metadata = { title: "Safety report" };

export default async function ReportPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }> }) {
  const ctx = await getCtx();
  const { id } = await params;
  const { submitted } = await searchParams;
  if (!isUuid(id)) notFound();
  const supabase = await db();
  const [{ data }, { data: acts }, { data: logs }] = await Promise.all([
    supabase.from("safety_reports_view").select("*").eq("id", id).maybeSingle(),
    supabase.from("safety_actions_view").select("*").eq("report_id", id).order("created_at", { ascending: true }),
    supabase.from("safety_log_view").select("*").eq("report_id", id).order("created_at", { ascending: true }),
  ]);
  const r = data as SafetyReport | null;
  if (!r) notFound(); // also what a worker gets for someone else's report
  const actions = (acts as SafetyAction[] | null) ?? [];
  const log = (logs as SafetyLog[] | null) ?? [];
  const photos = await signedPhotoUrls(supabase, [r.photo_path]);
  const tz = ctx.project.timezone;
  const staff = isStaff(ctx.role);
  const staffMembers = staff ? (await getMembers()).filter((m) => m.role !== "worker") : [];
  const urgent = r.status !== "resolved" && (r.severity === "high" || r.severity === "critical");

  return (
    <div className="space-y-5">
      <PageHeader
        title={r.ref}
        subtitle={<Link href="/safety" className="underline underline-offset-4">Back to reports</Link>}
        actions={<div className="flex flex-wrap gap-2"><SeverityBadge severity={r.severity} /><SafetyBadge status={r.status} /></div>}
      />

      {submitted ? (
        <Notice kind="success">
          <p className="font-display text-2xl font-bold">Report sent. Your reference is {r.ref}.</p>
          <p>Write it down if you need to mention it. You will get a notification each time the status changes. Right now it is <strong>{label(r.status)}</strong>: no one has reviewed it yet.</p>
        </Notice>
      ) : null}
      <SafetyReminder />

      <Card urgent={urgent}>
        <h2 className="font-display text-2xl font-bold">{label(r.type)}</h2>
        <p className="mt-2 max-w-prose whitespace-pre-wrap">{r.description}</p>
        <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div><dt className="text-sm text-ink-soft">Where</dt><dd className="font-semibold">{r.location}</dd></div>
          <div><dt className="text-sm text-ink-soft">When it happened</dt><dd className="font-semibold">{fmtDateTime(r.occurred_at, tz)}</dd></div>
          <div><dt className="text-sm text-ink-soft">Reported by</dt><dd className="font-semibold">{r.reporter_name ?? "Unknown"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Responsible person</dt><dd className="font-semibold">{r.assignee_name ?? "Not assigned yet"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Who can see this report</dt><dd className="font-semibold">The reporter, engineers and managers</dd></div>
        </dl>
        {r.photo_path && photos[r.photo_path] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photos[r.photo_path]} alt="Photo attached to the report" className="mt-4 max-h-80 rounded-md border border-ink/20" />
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Follow-up actions</SectionTitle>
        {actions.length === 0 ? (
          <p className="text-ink-soft">No follow-up action has been recorded yet. This does not mean the hazard has been dealt with.</p>
        ) : (
          <ul className="divide-y-2 divide-ink/10">
            {actions.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">{a.description}</p>
                  <p className="text-sm text-ink-soft">
                    {a.assignee_name ? `For ${a.assignee_name} · ` : ""}
                    {a.done_at ? `Done by ${a.done_by_name ?? "unknown"} on ${fmtDateTime(a.done_at, tz)}` : "Not done yet"}
                  </p>
                </div>
                {a.done_at ? <Badge tone="go">Done</Badge> : staff ? <CompleteActionForm actionId={a.id} /> : <Badge tone="wait">Open</Badge>}
              </li>
            ))}
          </ul>
        )}
        {staff ? (
          <details className="mt-4 border-t-2 border-ink/10 pt-4">
            <summary className="min-h-12 cursor-pointer font-semibold">Add a follow-up action</summary>
            <div className="mt-3"><AddActionForm id={r.id} staff={staffMembers} /></div>
          </details>
        ) : null}
      </Card>

      {staff ? (
        <Card>
          <SectionTitle>Review this report</SectionTitle>
          <ReviewForm id={r.id} status={r.status} assignedTo={r.assigned_to} staff={staffMembers} manager={ctx.role === "manager"} />
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Status history</SectionTitle>
        <ol className="space-y-3">
          {log.map((l) => (
            <li key={l.id} className="border-l-4 border-ink/30 pl-3">
              <p className="font-semibold">
                {l.from_status ? `${label(l.from_status)} → ${label(l.to_status)}` : label(l.to_status)}
              </p>
              <p className="text-sm text-ink-soft">{l.actor_name ?? "Unknown"} · {fmtDateTime(l.created_at, tz)}</p>
              {l.note ? <p>{l.note}</p> : null}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
