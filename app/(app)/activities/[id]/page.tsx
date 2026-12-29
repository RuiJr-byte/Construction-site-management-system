import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { getMembers } from "@/lib/data";
import { signedPhotoUrls } from "@/lib/photos";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { isUuid } from "@/lib/form";
import type { Activity, ProgressUpdate, TaskAssignment } from "@/lib/types";
import { ActivityBadge, Badge, Card, PageHeader, ProgressBar, SectionTitle, TaskBadge } from "@/components/ui";
import { ProgressForm } from "../progress-form";
import { ActivityForm } from "../activity-form";
import { AssignTaskForm } from "@/app/(app)/tasks/task-forms";
import { editActivity } from "@/app/actions-activities";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!isStaff(ctx.role)) redirect("/dashboard");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await db();
  const [{ data }, { data: ups }, { data: taskRows }, allMembers] = await Promise.all([
    supabase.from("activities_view").select("*").eq("id", id).maybeSingle(),
    supabase.from("progress_updates_view").select("*").eq("activity_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("task_assignments_view").select("*").eq("activity_id", id).order("created_at", { ascending: false }),
    getMembers(),
  ]);
  const a = data as Activity | null;
  if (!a) notFound();
  const updates = (ups as ProgressUpdate[] | null) ?? [];
  const tasks = (taskRows as TaskAssignment[] | null) ?? [];
  const photos = await signedPhotoUrls(supabase, updates.map((u) => u.photo_path));
  const tz = ctx.project.timezone;
  const engineers = allMembers.filter((m) => m.role !== "worker");
  const workers = allMembers.filter((m) => m.role === "worker");

  return (
    <div className="space-y-5">
      <PageHeader
        title={a.name}
        subtitle={<Link href="/activities" className="underline underline-offset-4">Back to activities</Link>}
        actions={<div className="flex gap-2">{a.is_milestone ? <Badge tone="dark">Milestone</Badge> : null}<ActivityBadge status={a.status} /></div>}
      />

      <Card urgent={a.status === "delayed"}>
        <ProgressBar value={a.progress_pct} tone={a.status === "delayed" ? "signal" : a.status === "completed" ? "go" : "ink"} />
        {a.status === "delayed" && a.delay_reason ? <p className="mt-3 font-semibold text-signal">Delayed: {a.delay_reason}</p> : null}
        {a.description ? <p className="mt-3 max-w-prose">{a.description}</p> : null}
        <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-3">
          <div><dt className="text-sm text-ink-soft">Responsible engineer</dt><dd className="font-semibold">{a.engineer_name ?? "Not assigned"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Site area</dt><dd className="font-semibold">{a.site_area ?? "-"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Planned</dt><dd className="font-semibold">{fmtDate(a.planned_start)} to {fmtDate(a.planned_end)}</dd></div>
          <div><dt className="text-sm text-ink-soft">Actual start</dt><dd className="font-semibold">{fmtDate(a.actual_start)}</dd></div>
          <div><dt className="text-sm text-ink-soft">Actual end</dt><dd className="font-semibold">{fmtDate(a.actual_end)}</dd></div>
        </dl>
      </Card>

      <Card>
        <SectionTitle>Update progress</SectionTitle>
        <ProgressForm id={a.id} status={a.status} progress={a.progress_pct} delayReason={a.delay_reason} />
      </Card>

      <Card>
        <SectionTitle action={<Link href="/tasks" className="text-sm font-semibold text-steel hover:underline">All worker tasks</Link>}>
          Worker tasks on this activity ({tasks.length})
        </SectionTitle>
        {tasks.length > 0 ? (
          <ul className="mb-4 divide-y divide-line">
            {tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-semibold">{t.title}</span>
                  <span className="block text-sm text-ink-soft">
                    {t.worker_name ?? "Worker"}
                    {t.due_date ? ` · Due ${fmtDate(t.due_date)}` : ""}
                    {t.worker_note ? ` · "${t.worker_note}"` : ""}
                  </span>
                </div>
                <TaskBadge status={t.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-ink-soft">No worker tasks assigned to this activity yet.</p>
        )}
        <div className="border-t border-line pt-4">
          <h3 className="mb-2 font-semibold">Assign a worker to this activity</h3>
          <AssignTaskForm workers={workers} defaultActivityId={a.id} defaultSiteArea={a.site_area ?? ""} />
        </div>
      </Card>

      <Card>
        <SectionTitle>Progress history</SectionTitle>
        {updates.length === 0 ? (
          <p className="text-ink-soft">No progress has been recorded yet.</p>
        ) : (
          <ol className="space-y-4">
            {updates.map((u) => (
              <li key={u.id} className="border-l-4 border-ink/30 pl-3">
                <p className="font-semibold">
                  {u.progress_pct}% · <ActivityBadge status={u.status} />
                </p>
                <p className="text-sm text-ink-soft">{u.author_name ?? "Unknown"} · {fmtDateTime(u.created_at, tz)}</p>
                {u.note ? <p className="mt-1">{u.note}</p> : null}
                {u.delay_reason ? <p className="mt-1 text-signal">Delay reason: {u.delay_reason}</p> : null}
                {u.photo_path && photos[u.photo_path] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photos[u.photo_path]} alt="Photo of the work" className="mt-2 max-h-64 rounded-md border border-ink/20" />
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Card>

      {ctx.role === "manager" ? (
        <Card>
          <SectionTitle>Edit the plan</SectionTitle>
          <ActivityForm action={editActivity} engineers={engineers} activity={a} submitLabel="Save plan" />
        </Card>
      ) : null}
    </div>
  );
}
