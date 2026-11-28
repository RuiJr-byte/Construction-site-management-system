import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { setNewPassword } from "@/app/actions-auth";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-bold">Choose a new password</h1>
      <p className="mb-4 text-ink-soft">Use at least 8 characters.</p>
      <ActionForm action={setNewPassword}>
        <Field label="New password" htmlFor="password">
          <input id="password" name="password" type="password" minLength={8} className={inputCls} autoComplete="new-password" required />
        </Field>
        <Field label="Repeat the new password" htmlFor="confirm">
          <input id="confirm" name="confirm" type="password" minLength={8} className={inputCls} autoComplete="new-password" required />
        </Field>
        <SubmitButton className="w-full">Save password</SubmitButton>
      </ActionForm>
    </>
  );
}
