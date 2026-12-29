"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { assignWorkerTask, removeTaskAssignment, updateTaskStatus } from "@/app/actions-tasks";
import type { TaskAssignment } from "@/lib/types";

export function AssignTaskForm({
  workers,
  activities,
  defaultActivityId = "",
  defaultSiteArea = "",
}: {
  workers: { id: string; full_name: string }[];
  activities?: { id: string; name: string; site_area: string | null }[];
  defaultActivityId?: string;
  defaultSiteArea?: string;
}) {
  if (workers.length === 0) {
    return <p className="text-ink-soft">Add workers to this project first to assign tasks.</p>;
  }
  return (
    <ActionForm action={assignWorkerTask} resetOnSuccess>
      {defaultActivityId && !activities ? (
        <input type="hidden" name="activity_id" value={defaultActivityId} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Worker" htmlFor="tk-worker">
          <select id="tk-worker" name="worker_id" className={inputCls} required>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>{w.full_name}</option>
            ))}
          </select>
        </Field>
        <Field label="Task title" htmlFor="tk-title">
          <input
            id="tk-title"
            name="title"
            className={inputCls}
            placeholder="e.g. Install perimeter guardrails on Level 1"
            required
          />
        </Field>
        {activities ? (
          <Field label="Related activity (optional)" htmlFor="tk-act">
            <select id="tk-act" name="activity_id" defaultValue={defaultActivityId} className={inputCls}>
              <option value="">Standalone task</option>
              {activities.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Site area (optional)" htmlFor="tk-area">
          <input
            id="tk-area"
            name="site_area"
            defaultValue={defaultSiteArea}
            className={inputCls}
            placeholder="e.g. Level 0, East stairwell"
          />
        </Field>
        <Field label="Due date (optional)" htmlFor="tk-due">
          <input id="tk-due" name="due_date" type="date" className={inputCls} />
        </Field>
      </div>
      <Field label="Instructions (optional)" htmlFor="tk-inst">
        <textarea
          id="tk-inst"
          name="instructions"
          rows={2}
          className={inputCls}
          placeholder="Tools needed, safety checks or step-by-step details"
        />
      </Field>
      <SubmitButton pending="Assigning…">Assign task</SubmitButton>
    </ActionForm>
  );
}

export function WorkerTaskUpdateForm({ task, isStaffView = false }: { task: TaskAssignment; isStaffView?: boolean }) {
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      <ActionForm action={updateTaskStatus} className="space-y-2">
        <input type="hidden" name="id" value={task.id} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-52">
            <label htmlFor={`note-${task.id}`} className="mb-1 block text-sm font-semibold">
              Note (optional)
            </label>
            <input
              id={`note-${task.id}`}
              name="worker_note"
              defaultValue={task.worker_note ?? ""}
              placeholder="e.g. Completed north side, materials stored"
              className={inputCls}
            />
          </div>
          {task.status === "assigned" ? (
            <SubmitButton name="status" value="in_progress" variant="dark" pending="Starting…">
              Start task
            </SubmitButton>
          ) : null}
          {task.status !== "done" ? (
            <SubmitButton name="status" value="done" variant="primary" pending="Saving…">
              Mark done
            </SubmitButton>
          ) : (
            <SubmitButton name="status" value="in_progress" variant="ghost" pending="Reopening…">
              Reopen
            </SubmitButton>
          )}
        </div>
      </ActionForm>
      {isStaffView ? (
        <ActionForm action={removeTaskAssignment} className="inline-block">
          <input type="hidden" name="id" value={task.id} />
          <SubmitButton variant="ghost" confirm="Remove this task assignment?" pending="Removing…">
            Remove task
          </SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  );
}
