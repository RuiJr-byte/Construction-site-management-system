"use client";

import { btn, Card } from "@/components/ui";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card urgent>
      <h1 className="font-display text-xl font-bold">This page could not be loaded</h1>
      <p className="mt-1 text-ink-soft">Nothing was changed. Check your connection and try again.</p>
      <button type="button" className={`${btn.dark} mt-3`} onClick={reset}>Try again</button>
    </Card>
  );
}
