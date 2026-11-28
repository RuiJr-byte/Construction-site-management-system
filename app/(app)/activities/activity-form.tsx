"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import type { FormState } from "@/lib/errors";
import type { Activity } from "@/lib/types";

export function ActivityForm({
  action, engineers, activity, submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  engineers: { id: string; full_name: string; role: string }[];
  activity?: Activity;
  submitLabel: string;
}) {
  return (
    <ActionForm action={action}>
      {activity ? <input type="hidden" name="id" value={activity.id} /> : null}
      <Field label="Name" htmlFor="name">
        <input id="name" name="name" defaultValue={activity?.name ?? ""} className={inputCls} required />
      </Field>
      <Field label="Description" htmlFor="description">
        <textarea id="description" name="description" rows={3} defaultValue={activity?.description ?? ""} className={inputCls} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Planned start" htmlFor="planned_start">
          <input id="planned_start" name="planned_start" type="date" defaultValue={activity?.planned_start ?? ""} className={inputCls} />
        </Field>
        <Field label="Planned end" htmlFor="planned_end">
          <input id="planned_end" name="planned_end" type="date" defaultValue={activity?.planned_end ?? ""} className={inputCls} />
        </Field>
        <Field label="Responsible engineer" htmlFor="engineer_id">
          <select id="engineer_id" name="engineer_id" defaultValue={activity?.engineer_id ?? ""} className={inputCls}>
            <option value="">Not assigned</option>
            {engineers.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
        </Field>
        <Field label="Site area" htmlFor="site_area">
          <input id="site_area" name="site_area" defaultValue={activity?.site_area ?? ""} className={inputCls} placeholder="e.g. Basement, Level 2" />
        </Field>
      </div>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" name="is_milestone" defaultChecked={activity?.is_milestone ?? false} className="size-6 accent-ink" />
        <span>This activity is a milestone</span>
      </label>
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
