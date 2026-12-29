import type { ReactNode } from "react";
import { HardHat } from "lucide-react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="survey-grid flex min-h-screen flex-col">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="mb-7 text-center text-white">
          <span className="mx-auto mb-5 grid size-20 place-items-center rounded-full bg-hivis text-ink shadow-[0_8px_24px_rgb(0_0_0/0.25)]" aria-hidden>
            <HardHat className="size-10" strokeWidth={2} />
          </span>
          <p className="font-display text-[2.5rem] uppercase leading-none tracking-wide">
            <span className="font-semibold opacity-85">Site</span> <span className="font-bold">Manager</span>
          </p>
          <p className="mx-auto mt-3 max-w-xs text-white/85">Attendance, progress and safety reporting for construction projects.</p>
        </div>
        <div className="pop-in rounded-2xl bg-paper p-6 shadow-[0_20px_50px_-12px_rgb(0_0_0/0.45)] sm:p-7">{children}</div>
      </main>
    </div>
  );
}
