"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { addAction, completeAction, updateReport } from "@/app/actions-safety";
import { label } from "@/lib/format";
import type { SafetyStatus } from "@/lib/types";

/** Only moves that the database allows, so the person never picks one that will be refused. */
function nextStatuses(current: SafetyStatus, manager: boolean): SafetyStatus[] {
  switch (current) {
    case "submitted": return ["under_review"];
    case "under_review": return ["action_required", "resolved"];
    case "action_required": return ["under_review", "resolved"];
    case "resolved": return manager ? ["under_review"] : [];
  }
}

export function ReviewForm({
  id, status, assignedTo, staff, manager,
}: { id: string; status: SafetyStatus; assignedTo: string | null; staff: { id: string; full_name: string }[]; manager: boolean }) {
  const options = nextStatuses(status, manager);
  return (
    <ActionForm action={updateReport}>
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Status" htmlFor="status">
          <select id="status" name="status" defaultValue={status} className={inputCls}>
            <option value={status}>{label(status)} (no change)</option>
            {options.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </Field>
        <Field label="Responsible person" htmlFor="assigned_to">
          <select id="assigned_to" name="assigned_to" defaultValue={assignedTo ?? ""} className={inputCls}>
            <option value="">Not assigned</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Note" htmlFor="note" hint="Required when you choose Action required or Resolved: say what must be done or what was done.">
        <textarea id="note" name="note" rows={3} className={inputCls} />
      </Field>
      <SubmitButton>Save update</SubmitButton>
    </ActionForm>
  );
}

export function AddActionForm({ id, staff }: { id: string; staff: { id: string; full_name: string }[] }) {
  return (
    <ActionForm action={addAction} resetOnSuccess>
      <input type="hidden" name="id" value={id} />
      <Field label="Follow-up action" htmlFor="description">
        <input id="description" name="description" className={inputCls} required placeholder="e.g. Install edge protection on level 2" />
      </Field>
      <Field label="Who does it" htmlFor="action_assignee">
        <select id="action_assignee" name="assigned_to" className={inputCls} defaultValue="">
          <option value="">Not assigned</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
      </Field>
      <SubmitButton variant="dark" pending="Adding…">Add action</SubmitButton>
    </ActionForm>
  );
}

export function CompleteActionForm({ actionId }: { actionId: string }) {
  return (
    <ActionForm action={completeAction} className="flex flex-col gap-2">
      <input type="hidden" name="action_id" value={actionId} />
      <SubmitButton variant="ghost" confirm="Mark this action as done? Only do this once the work has really been carried out.">Mark as done</SubmitButton>
    </ActionForm>
  );
}
