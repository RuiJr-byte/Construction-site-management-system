"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btn, Notice, SyncBadge } from "@/components/ui";
import { enqueueFormSubmission, type OutboxKind } from "@/lib/offline-outbox";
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

export interface OfflineQueueConfig {
  kind: OutboxKind;
  summary: (fd: FormData) => string;
}

/**
 * A form wired to a server action that returns { ok } or { error }.
 * When `offlineQueue` is configured and the device has no signal, saves the submission
 * to IndexedDB with explicit "Saved on this device" status (never implying server confirmation).
 */
export function ActionForm({
  action, children, className = "space-y-4", resetOnSuccess = false, offlineQueue,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  offlineQueue?: OfflineQueueConfig;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [offlineSaved, setOfflineSaved] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      aria-busy={pending}
      onSubmit={async (e) => {
        e.preventDefault();
        setOfflineSaved(null);
        const formEl = e.currentTarget;
        const fd = new FormData(formEl);
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.name) fd.set(submitter.name, submitter.value);

        if (offlineQueue && typeof navigator !== "undefined" && !navigator.onLine) {
          const item = await enqueueFormSubmission(offlineQueue.kind, offlineQueue.summary(fd), fd);
          setOfflineSaved(item.summary);
          formEl.reset();
          return;
        }

        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {offlineSaved ? (
        <Notice kind="warn">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>Not confirmed by the server yet.</strong>
            <SyncBadge status="saved" />
          </div>
          <p className="mt-1 text-sm">
            &ldquo;{offlineSaved}&rdquo; was saved on this device because you are offline. It will synchronize
            automatically when your internet connection returns.
          </p>
        </Notice>
      ) : null}
      {state?.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state?.ok ? <Notice kind="success">{state.ok}</Notice> : null}
    </form>
  );
}
