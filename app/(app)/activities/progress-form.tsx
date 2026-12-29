"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { updateProgress } from "@/app/actions-activities";
import type { ActivityStatus } from "@/lib/types";

const OPTIONS: [ActivityStatus, string][] = [
  ["pending", "Pending (not started)"],
  ["in_progress", "In progress"],
  ["delayed", "Delayed"],
  ["completed", "Completed (100 %)"],
];

export function ProgressForm({
  id, status: initialStatus, progress: initialProgress, delayReason,
}: { id: string; status: ActivityStatus; progress: number; delayReason: string | null }) {
  const [status, setStatus] = useState<ActivityStatus>(initialStatus);
  const [progress, setProgress] = useState(initialProgress);

  function chooseStatus(next: ActivityStatus) {
    setStatus(next);
    if (next === "completed") setProgress(100);
    if (next === "pending") setProgress(0);
    if (next === "in_progress" && progress === 100) setProgress(99);
    if (next === "in_progress" && progress === 0) setProgress(1);
  }
  function chooseProgress(value: number) {
    const v = Math.min(100, Math.max(0, Math.round(value) || 0));
    setProgress(v);
    if (v === 100) setStatus("completed");
    else if (status === "completed") setStatus("in_progress");
    else if (v === 0 && status === "in_progress") setStatus("pending");
    else if (v > 0 && status === "pending") setStatus("in_progress");
  }

  return (
    <ActionForm
      action={updateProgress}
      resetOnSuccess={false}
      offlineQueue={{
        kind: "progress_update",
        summary: (fd) => `Activity progress (${String(fd.get("progress") || 0)}% · ${String(fd.get("status") || "in_progress")})`,
      }}
    >
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Status" htmlFor="status">
          <select id="status" name="status" value={status} onChange={(e) => chooseStatus(e.target.value as ActivityStatus)} className={inputCls}>
            {OPTIONS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
          </select>
        </Field>
        <Field label="Progress (0 to 100 %)" htmlFor="progress">
          <div className="flex items-center gap-3">
            <input
              id="progress" name="progress" type="number" inputMode="numeric" min={0} max={100} step={1}
              value={progress} onChange={(e) => chooseProgress(Number(e.target.value))} className={`${inputCls} max-w-28`} required
            />
            <input
              aria-label="Progress slider" type="range" min={0} max={100} step={5} value={progress}
              onChange={(e) => chooseProgress(Number(e.target.value))} className="h-12 w-full accent-ink"
            />
          </div>
        </Field>
      </div>
      {status === "delayed" ? (
        <Field label="Reason for the delay (required)" htmlFor="delay_reason">
          <textarea id="delay_reason" name="delay_reason" rows={2} defaultValue={delayReason ?? ""} className={inputCls} required />
        </Field>
      ) : null}
      <Field label="Note: what work was done" htmlFor="note">
        <textarea id="note" name="note" rows={3} className={inputCls} />
      </Field>
      <Field label="Photo of the work (optional)" htmlFor="photo" hint="JPEG, PNG, WebP or HEIC, up to 8 MB.">
        <input id="photo" name="photo" type="file" accept="image/*" capture="environment" className={`${inputCls} py-3`} />
      </Field>
      <SubmitButton pending="Saving…">Save progress</SubmitButton>
    </ActionForm>
  );
}
