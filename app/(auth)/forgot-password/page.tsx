import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { requestReset } from "@/app/actions-auth";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 font-display text-2xl font-bold">Reset your password</h1>
      <p className="mb-4 text-ink-soft">Enter your email. We will send you a link to choose a new password.</p>
      <ActionForm action={requestReset}>
        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" className={inputCls} autoComplete="email" required />
        </Field>
        <SubmitButton pending="Sending…" className="w-full">Send reset link</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-center">
        <Link href="/login" className="font-semibold underline underline-offset-4">Back to sign in</Link>
      </p>
    </>
  );
}
