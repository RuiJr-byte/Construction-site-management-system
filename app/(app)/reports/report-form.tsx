"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { submitDailyReport } from "@/app/actions-reports";
import type { Activity, Equipment } from "@/lib/types";

const WEATHERS: [string, string][] = [
  ["clear", "Clear / sunny"],
  ["cloudy", "Cloudy / overcast"],
  ["rain", "Rain / wet"],
  ["wind", "High wind"],
  ["extreme_heat", "Extreme heat"],
  ["other", "Other"],
];

export function DailyReportForm({
  defaultDate,
  defaultWorkersCount,
  activities,
  equipment,
}: {
  defaultDate: string;
  defaultWorkersCount: number;
  activities: Pick<Activity, "id" | "name" | "status" | "site_area">[];
  equipment: Pick<Equipment, "id" | "name" | "asset_code" | "status">[];
}) {
  return (
    <ActionForm action={submitDailyReport}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Report date" htmlFor="dr-date">
          <input id="dr-date" name="report_date" type="date" defaultValue={defaultDate} max={defaultDate} className={inputCls} required />
        </Field>
        <Field label="Weather" htmlFor="dr-weather">
          <select id="dr-weather" name="weather" defaultValue="clear" className={inputCls}>
            {WEATHERS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </Field>
        <Field label="Temperature (°C, optional)" htmlFor="dr-temp">
          <input id="dr-temp" name="temperature_c" type="number" min={-40} max={65} placeholder="e.g. 22" className={inputCls} />
        </Field>
      </div>

      <Field label="Site & ground conditions (optional)" htmlFor="dr-cond">
        <input
          id="dr-cond"
          name="site_conditions"
          className={inputCls}
          placeholder="e.g. Dry ground, crane access clear, concrete deliveries on schedule"
        />
      </Field>

      <Field label="Work completed today" htmlFor="dr-work">
        <textarea
          id="dr-work"
          name="work_completed"
          rows={4}
          minLength={5}
          required
          className={inputCls}
          placeholder="Summarize the construction work carried out and completed across the site today."
        />
      </Field>

      {activities.length > 0 ? (
        <fieldset>
          <legend className="mb-1.5 font-semibold">Activities worked on today (optional)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {activities.map((a) => (
              <label
                key={a.id}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-ink/25 bg-white px-3 py-2 has-[:checked]:border-ink has-[:checked]:bg-hivis/20"
              >
                <input
                  type="checkbox"
                  name="activity_ids"
                  value={a.id}
                  defaultChecked={a.status === "in_progress"}
                  className="size-5 shrink-0 accent-ink"
                />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{a.name}</span>
                  {a.site_area ? <span className="block text-sm text-ink-soft">{a.site_area}</span> : null}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Workers on site"
          htmlFor="dr-workers"
          hint="Pre-filled from today's QR attendance check-ins."
        >
          <input
            id="dr-workers"
            name="workers_on_site"
            type="number"
            min={0}
            defaultValue={defaultWorkersCount}
            className={inputCls}
          />
        </Field>
        <Field label="Equipment usage summary (optional)" htmlFor="dr-eqsum">
          <input
            id="dr-eqsum"
            name="equipment_summary"
            className={inputCls}
            placeholder="e.g. Tower crane 7h, concrete pump 4h"
          />
        </Field>
      </div>

      {equipment.length > 0 ? (
        <fieldset>
          <legend className="mb-1.5 font-semibold">Equipment used today (optional)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {equipment.map((e) => (
              <label
                key={e.id}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-ink/25 bg-white px-3 py-2 has-[:checked]:border-ink has-[:checked]:bg-hivis/20"
              >
                <input
                  type="checkbox"
                  name="equipment_ids"
                  value={e.id}
                  defaultChecked={e.status === "in_use"}
                  className="size-5 shrink-0 accent-ink"
                />
                <span className="truncate font-semibold">{e.name} ({e.asset_code})</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Problems or delays (optional)" htmlFor="dr-delays">
          <textarea
            id="dr-delays"
            name="issues_delays"
            rows={3}
            className={inputCls}
            placeholder="Material delays, weather stoppages, equipment breakdowns…"
          />
        </Field>
        <Field label="Safety observations (optional)" htmlFor="dr-safety">
          <textarea
            id="dr-safety"
            name="safety_observations"
            rows={3}
            className={inputCls}
            placeholder="Toolbox talks, PPE checks, housekeeping notes…"
          />
        </Field>
      </div>

      <Field label="Additional notes (optional)" htmlFor="dr-notes">
        <textarea id="dr-notes" name="notes" rows={2} className={inputCls} placeholder="Visitors, inspections, handover notes for tomorrow…" />
      </Field>

      <Field label="Site photos (optional, up to 4)" htmlFor="dr-photos" hint="JPEG, PNG, WebP or HEIC, up to 8 MB each.">
        <input id="dr-photos" name="photos" type="file" accept="image/*" multiple className={`${inputCls} py-3`} />
      </Field>

      <SubmitButton pending="Submitting daily report…">Submit daily report</SubmitButton>
    </ActionForm>
  );
}
