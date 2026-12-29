import type { Metadata } from "next";
import Link from "next/link";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { getMembers } from "@/lib/data";
import { fmtDate, fmtDateTime, todayIn } from "@/lib/format";
import type { Activity, TaskAssignment } from "@/lib/types";
import { Badge, Card, Empty, PageHeader, SectionTitle, Stat, TaskBadge } from "@/components/ui";
import { AssignTaskForm, WorkerTaskUpdateForm } from "./task-forms";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage() {
  const ctx = await getCtx();
  const staff = isStaff(ctx.role);
  const supabase = await db();
  const tz = ctx.project.timezone;
  const today = todayIn(tz);

  let taskQuery = supabase
    .from("task_assignments_view")
    .select("*")
    .order("status", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (!staff) taskQuery = taskQuery.eq("worker_id", ctx.userId);

  const [{ data: taskRows }, members, { data: actRows }] = await Promise.all([
    taskQuery,
    staff ? getMembers() : Promise.resolve([]),
    staff
      ? supabase
          .from("activities_view")
          .select("id, name, site_area")
          .neq("status", "completed")
          .order("name", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const tasks = (taskRows as TaskAssignment[] | null) ?? [];
  const openTasks = tasks.filter((t) => t.status !== "done");
  const doneTasks = tasks.filter((t) => t.status === "done");
  const workers = members.filter((m) => m.role === "worker");
  const activities = (actRows as Pick<Activity, "id" | "name" | "site_area">[] | null) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={staff ? "Worker tasks" : "My tasks"}
        subtitle={
          staff
            ? "Assign daily tasks to site workers and track what has been started or finished."
            : "Tasks assigned to you by your site engineer or project manager."
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Stat value={tasks.filter((t) => t.status === "assigned").length} name="Assigned" tone="wait" />
        <Stat value={tasks.filter((t) => t.status === "in_progress").length} name="In progress" />
        <Stat value={doneTasks.length} name="Completed" tone="go" />
      </div>

      {staff ? (
        <Card>
          <SectionTitle>Assign a new task</SectionTitle>
          <AssignTaskForm workers={workers} activities={activities} />
        </Card>
      ) : null}

      {openTasks.length === 0 && doneTasks.length === 0 ? (
        <Empty title={staff ? "No worker tasks assigned yet" : "No tasks assigned to you"}>
          {staff
            ? "Use the form above or open any activity to assign tasks to workers."
            : "When your supervisor assigns you a site task, it will appear here and in your alerts."}
        </Empty>
      ) : null}

      {openTasks.length > 0 ? (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">Open tasks ({openTasks.length})</h2>
          {openTasks.map((t) => {
            const overdue = t.due_date && t.due_date < today;
            return (
              <Card key={t.id} urgent={Boolean(overdue)}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-lg">{t.title}</h3>
                    <p className="text-sm text-ink-soft">
                      {staff ? `Assigned to ${t.worker_name ?? "Worker"} · ` : ""}
                      {t.site_area ? `Area: ${t.site_area} · ` : ""}
                      {t.due_date ? `Due ${fmtDate(t.due_date)}` : "No due date"}
                      {t.assigned_by_name ? ` · by ${t.assigned_by_name}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {overdue ? <Badge tone="signal">Overdue</Badge> : null}
                    <TaskBadge status={t.status} />
                  </div>
                </div>
                {t.activity_name ? (
                  <p className="mt-1.5 text-sm font-semibold text-steel">
                    Activity:{" "}
                    {staff && t.activity_id ? (
                      <Link href={`/activities/${t.activity_id}`} className="underline underline-offset-4">
                        {t.activity_name}
                      </Link>
                    ) : (
                      t.activity_name
                    )}
                  </p>
                ) : null}
                {t.instructions ? <p className="mt-2 whitespace-pre-line">{t.instructions}</p> : null}
                <WorkerTaskUpdateForm task={t} isStaffView={staff} />
              </Card>
            );
          })}
        </div>
      ) : null}

      {doneTasks.length > 0 ? (
        <Card>
          <SectionTitle>Completed tasks ({doneTasks.length})</SectionTitle>
          <ul className="divide-y divide-line">
            {doneTasks.slice(0, 20).map((t) => (
              <li key={t.id} className="py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{t.title}</span>
                  <TaskBadge status={t.status} />
                </div>
                <p className="text-sm text-ink-soft">
                  {staff ? `${t.worker_name ?? "Worker"} · ` : ""}
                  {t.completed_at ? `Completed ${fmtDateTime(t.completed_at, tz)}` : ""}
                  {t.worker_note ? ` · Note: ${t.worker_note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
