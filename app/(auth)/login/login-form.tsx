"use client";

import { useState } from "react";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { signIn } from "@/app/actions-auth";

export function LoginForm({ next }: { next: string }) {
  const [show, setShow] = useState(false);
  return (
    <ActionForm action={signIn}>
      <input type="hidden" name="next" value={next} />
      <Field label="Email or employee ID" htmlFor="identifier">
        <input id="identifier" name="identifier" className={inputCls} autoComplete="username" autoCapitalize="none" required />
      </Field>
      <Field label="Password" htmlFor="password">
        <div className="flex gap-2">
          <input id="password" name="password" type={show ? "text" : "password"} className={inputCls} autoComplete="current-password" required />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-pressed={show}
            className="min-h-12 shrink-0 rounded-lg border border-ink/30 bg-paper px-3 font-semibold transition-colors hover:bg-steel-tint/60"
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </Field>
      <SubmitButton pending="Signing in…" className="w-full">Sign in</SubmitButton>
      <p className="text-center">
        <Link href="/forgot-password" className="font-semibold underline underline-offset-4">Forgot your password?</Link>
      </p>
    </ActionForm>
  );
}
