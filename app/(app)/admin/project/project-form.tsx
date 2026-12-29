"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { updateProject } from "@/app/actions-admin";
import type { Project } from "@/lib/types";

export function ProjectForm({ project: p }: { project: Project }) {
  return (
    <ActionForm action={updateProject}>
      <Field label="Project name" htmlFor="name"><input id="name" name="name" defaultValue={p.name} className={inputCls} required /></Field>
      <Field label="Location" htmlFor="location"><input id="location" name="location" defaultValue={p.location ?? ""} className={inputCls} /></Field>
      <Field label="Description" htmlFor="description"><textarea id="description" name="description" rows={3} defaultValue={p.description ?? ""} className={inputCls} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start date" htmlFor="start_date"><input id="start_date" name="start_date" type="date" defaultValue={p.start_date ?? ""} className={inputCls} /></Field>
        <Field label="End date" htmlFor="end_date"><input id="end_date" name="end_date" type="date" defaultValue={p.end_date ?? ""} className={inputCls} /></Field>
        <Field label="Status" htmlFor="status">
          <select id="status" name="status" defaultValue={p.status} className={inputCls}>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="completed">Completed</option>
          </select>
        </Field>
        <Field label="Normal start of work" htmlFor="work_start" hint="Check-ins after this time count as late.">
          <input id="work_start" name="work_start" type="time" defaultValue={p.work_start.slice(0, 5)} className={inputCls} required />
        </Field>
      </div>
      <Field label="Time zone" htmlFor="timezone" hint="A name such as Europe/Lisbon, Africa/Luanda or Asia/Famagusta.">
        <input id="timezone" name="timezone" defaultValue={p.timezone} className={inputCls} required />
      </Field>
      <SubmitButton>Save project</SubmitButton>
    </ActionForm>
  );
}
