import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6">
        <div className="brand-rule mb-4 h-1 w-16" aria-hidden />
        <p className="font-display text-4xl font-bold leading-tight">Site Manager</p>
        <p className="mt-3 text-ink-soft">Attendance, progress and safety reporting for construction projects.</p>
      </div>
      <div className="rounded-lg border border-line bg-paper p-6 shadow-md">{children}</div>
    </main>
  );
}
