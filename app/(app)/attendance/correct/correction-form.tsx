"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { requestCorrection } from "@/app/actions-attendance";

export function CorrectionForm({
  people, defaultUser, defaultTime, staff,
}: { people: { id: string; full_name: string }[]; defaultUser: string; defaultTime: string; staff: boolean }) {
  return (
    <ActionForm action={requestCorrection} resetOnSuccess>
      {staff ? (
        <Field label="Who is this for?" htmlFor="user">
          <select id="user" name="user" defaultValue={defaultUser} className={inputCls}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
        </Field>
      ) : null}
      <Field label="Which record is missing?" htmlFor="event">
        <select id="event" name="event" defaultValue="check_in" className={inputCls}>
          <option value="check_in">Check in</option>
          <option value="check_out">Check out</option>
        </select>
      </Field>
      <Field label="Date and time it should show" htmlFor="time" hint="In the project's local time. Up to 30 days back.">
        <input id="time" name="time" type="datetime-local" defaultValue={defaultTime} className={inputCls} required />
      </Field>
      <Field label="What went wrong?" htmlFor="reason">
        <textarea id="reason" name="reason" rows={3} className={inputCls} required minLength={5}
          placeholder="e.g. The QR code would not scan at the gate." />
      </Field>
      <SubmitButton pending="Sending…">Send request</SubmitButton>
    </ActionForm>
  );
}
