"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btn, Notice } from "@/components/ui";
import type { FormState } from "@/lib/errors";

export function SubmitButton({
  children, pending: pendingText = "Saving…", variant = "primary", className = "", name, value, confirm,
}: {
  children: ReactNode; pending?: string; variant?: keyof typeof btn; className?: string;
  name?: string; value?: string;
  /** Ask "are you sure?" first (NFR-03: confirm before important or irreversible actions). */
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      onClick={confirm ? (e) => { if (!window.confirm(confirm)) e.preventDefault(); } : undefined}
      className={`${btn[variant]} ${className}`}
    >
      {pending ? pendingText : children}
    </button>
  );
}

/**
 * A form wired to a server action that returns { ok } or { error }.
 * Shows the error or success message, and keeps what the person typed when there is an error
 * (React would otherwise clear the fields after every submit).
 */
export function ActionForm({
  action, children, className = "space-y-4", resetOnSuccess = false,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.name) fd.set(submitter.name, submitter.value);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok ? <Notice kind="success">{state.ok}</Notice> : null}
    </form>
  );
}
