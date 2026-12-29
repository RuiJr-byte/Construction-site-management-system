"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { btn, Field, inputCls } from "@/components/ui";
import { createQr, setQrActive, updateQrValidity } from "@/app/actions-admin";

export interface Presets { now: string; today: string; week: string; month: string }

/** From / until fields (project time zone) with one-click presets. Empty = no limit. */
function ValidityFields({ presets, from = "", until = "", idPrefix }: { presets: Presets; from?: string; until?: string; idPrefix: string }) {
  const [f, setF] = useState(from);
  const [u, setU] = useState(until);
  const chip = "rounded-md border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper-2";
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">Validity period <span className="font-normal text-ink-soft">(optional, project time zone)</span></legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Valid from" htmlFor={`${idPrefix}from`} hint="Leave empty to start immediately.">
          <input id={`${idPrefix}from`} name="valid_from" type="datetime-local" value={f} onChange={(e) => setF(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Valid until" htmlFor={`${idPrefix}until`} hint="Leave empty for no end date.">
          <input id={`${idPrefix}until`} name="valid_until" type="datetime-local" value={u} onChange={(e) => setU(e.target.value)} className={inputCls} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Quick periods">
        <button type="button" className={chip} onClick={() => { setF(presets.now); setU(presets.today); }}>Today only</button>
        <button type="button" className={chip} onClick={() => { setF(presets.now); setU(presets.week); }}>7 days</button>
        <button type="button" className={chip} onClick={() => { setF(presets.now); setU(presets.month); }}>30 days</button>
        <button type="button" className={chip} onClick={() => { setF(""); setU(""); }}>No limit</button>
      </div>
    </fieldset>
  );
}

export function CreateQrForm({ presets }: { presets: Presets }) {
  return (
    <ActionForm action={createQr} resetOnSuccess>
      <Field label="Label" htmlFor="label"><input id="label" name="label" defaultValue="Main gate" className={inputCls} /></Field>
      <ValidityFields presets={presets} idPrefix="new-" />
      <SubmitButton pending="Creating…">Create QR code</SubmitButton>
    </ActionForm>
  );
}

export function ValidityForm({ id, presets, from, until }: { id: string; presets: Presets; from: string; until: string }) {
  return (
    <details className="no-print mt-3 rounded-md border border-line p-3">
      <summary className="cursor-pointer font-semibold">Change validity period</summary>
      <ActionForm action={updateQrValidity} className="mt-3 space-y-3">
        <input type="hidden" name="id" value={id} />
        <ValidityFields presets={presets} from={from} until={until} idPrefix={`${id}-`} />
        <SubmitButton variant="dark" pending="Saving…">Save period</SubmitButton>
      </ActionForm>
    </details>
  );
}

export function QrToggle({ id, active }: { id: string; active: boolean }) {
  return (
    <ActionForm action={setQrActive} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <SubmitButton
        variant={active ? "ghost" : "dark"}
        confirm={active ? "Deactivate this QR code? Workers will not be able to check in with it." : undefined}
      >
        {active ? "Deactivate" : "Activate again"}
      </SubmitButton>
    </ActionForm>
  );
}

export function PrintButton() {
  return <button type="button" className={btn.dark} onClick={() => window.print()}>Print</button>;
}
