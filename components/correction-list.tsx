import { fmtDay, fmtTime, label } from "@/lib/format";
import type { Correction } from "@/lib/types";
import { Badge } from "@/components/ui";

const tone = { pending: "wait", approved: "go", rejected: "signal" } as const;

export function CorrectionList({ items, tz }: { items: Correction[]; tz: string }) {
  return (
    <ul className="divide-y-2 divide-ink/10">
      {items.map((c) => (
        <li key={c.id} className="py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              {c.subject_name ? `${c.subject_name} · ` : ""}{label(c.requested_event)} · {fmtDay(c.requested_time, tz)} {fmtTime(c.requested_time, tz)}
            </span>
            <Badge tone={tone[c.status]}>{label(c.status)}</Badge>
          </div>
          <p className="text-ink-soft">{c.reason}</p>
          {c.review_note ? <p className="text-sm text-ink-soft">Reviewer ({c.reviewed_by_name ?? "manager"}): {c.review_note}</p> : null}
        </li>
      ))}
    </ul>
  );
}
