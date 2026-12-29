"use client";

import { Printer } from "lucide-react";
import { btn } from "@/components/ui";

export function PrintButton({ label = "Print / Save PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`no-print ${btn.ghost}`}
    >
      <Printer className="size-4" aria-hidden />
      <span>{label}</span>
    </button>
  );
}
