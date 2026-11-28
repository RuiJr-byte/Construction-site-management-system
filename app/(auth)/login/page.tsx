import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in" };

async function Body({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "", error } = await searchParams;
  return (
    <>
      {error === "inaccessible" ? (
        <div className="mb-4">
          <Notice kind="error">
            This account is not active on a project. Ask your project manager to check your access.
          </Notice>
        </div>
      ) : null}
      <LoginForm next={next} />
    </>
  );
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  return (
    <>
      <h1 className="mb-4 font-display text-2xl font-bold">Sign in</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Body searchParams={searchParams} />
      </Suspense>
      <p className="mt-5 border-t-2 border-ink/10 pt-4 text-sm text-ink-soft">
        Accounts are created by your project manager. You cannot sign up on your own.
      </p>
    </>
  );
}
