"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { reviewCorrection } from "@/app/actions-attendance";

export function ReviewForm({ id }: { id: string }) {
  return (
    <ActionForm action={reviewCorrection}>
      <input type="hidden" name="id" value={id} />
      <Field label="Note (required to reject)" htmlFor={`note-${id}`}>
        <input id={`note-${id}`} name="note" className={inputCls} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="decision" value="approve" pending="Saving…" confirm="Approve this request? A new attendance record will be added.">Approve</SubmitButton>
        <SubmitButton name="decision" value="reject" variant="ghost" pending="Saving…" confirm="Reject this request?">Reject</SubmitButton>
      </div>
    </ActionForm>
  );
}
