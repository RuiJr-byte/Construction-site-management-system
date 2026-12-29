"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { submitReport } from "@/app/actions-safety";

const TYPES: [string, string][] = [
  ["unsafe_condition", "Unsafe condition"],
  ["near_miss", "Near miss"],
  ["accident", "Accident"],
  ["other", "Other"],
];
const SEVERITIES: [string, string, string][] = [
  ["low", "Low", "Minor, no one is at risk now"],
  ["medium", "Medium", "Could hurt someone if not fixed"],
  ["high", "High", "Serious danger, supervisors are alerted now"],
  ["critical", "Critical", "Immediate danger to life, supervisors are alerted now"],
];

export function ReportForm({ defaultTime }: { defaultTime: string }) {
  return (
    <ActionForm
      action={submitReport}
      offlineQueue={{
        kind: "safety_report",
        summary: (fd) => `Safety report (${String(fd.get("severity") || "medium")}) · ${String(fd.get("location") || "Site")}`,
      }}
    >
      <fieldset>
        <legend className="mb-1 font-semibold">What kind of report is it?</legend>
        <div className="grid grid-cols-2 gap-2">
          {TYPES.map(([v, text], i) => (
            <label key={v} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-ink/40 bg-white px-3 has-[:checked]:border-ink has-[:checked]:bg-hivis/20">
              <input type="radio" name="type" value={v} defaultChecked={i === 0} className="size-5 accent-ink" required />
              <span className="font-semibold">{text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="What did you see?" htmlFor="description">
        <textarea id="description" name="description" rows={4} className={inputCls} required minLength={5}
          placeholder="Describe the hazard or what happened." />
      </Field>
      <Field label="Where is it?" htmlFor="location">
        <input id="location" name="location" className={inputCls} required placeholder="e.g. Level 2, east stairwell" />
      </Field>
      <Field label="When did it happen?" htmlFor="occurred_at" hint="In the project's local time.">
        <input id="occurred_at" name="occurred_at" type="datetime-local" defaultValue={defaultTime} className={inputCls} required />
      </Field>
      <fieldset>
        <legend className="mb-1 font-semibold">How severe is it?</legend>
        <div className="space-y-2">
          {SEVERITIES.map(([v, text, hint]) => (
            <label key={v} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-ink/40 bg-white px-3 py-2 has-[:checked]:border-ink has-[:checked]:bg-hivis/20">
              <input type="radio" name="severity" value={v} defaultChecked={v === "medium"} className="size-5 accent-ink" required />
              <span><span className="block font-semibold">{text}</span><span className="block text-sm text-ink-soft">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Photo (optional)" htmlFor="photo" hint="JPEG, PNG, WebP or HEIC, up to 8 MB.">
        <input id="photo" name="photo" type="file" accept="image/*" capture="environment" className={`${inputCls} py-3`} />
      </Field>
      <SubmitButton pending="Sending report…" className="w-full sm:w-auto">Send report</SubmitButton>
    </ActionForm>
  );
}
