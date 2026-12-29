"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, X } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import type { NotificationRow } from "@/lib/types";

function alertHref(n: Pick<NotificationRow, "target_kind" | "target_id">, staff: boolean): string {
  if (n.target_kind === "safety_report" && n.target_id) return `/safety/${n.target_id}`;
  if (n.target_kind === "equipment" && n.target_id) return `/equipment/${n.target_id}`;
  if (n.target_kind === "activity" && n.target_id) return `/activities/${n.target_id}`;
  if (n.target_kind === "daily_report" && n.target_id) return `/reports/${n.target_id}`;
  if (n.target_kind === "task") return "/tasks";
  if (n.target_kind === "correction") return staff ? "/attendance/corrections" : "/attendance";
  return "/notifications";
}

export function RealtimeAlerts({ userId, staff }: { userId: string; staff: boolean }) {
  const router = useRouter();
  const [liveAlert, setLiveAlert] = useState<NotificationRow | null>(null);

  useEffect(() => {
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel(`user-alerts-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as NotificationRow;
          router.refresh();
          if (row.type === "urgent_safety" || row.type === "equipment_fault") {
            setLiveAlert(row);
          }
        },
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [router, userId]);

  if (!liveAlert) return null;

  return (
    <div role="alert" className="no-print border-b-2 border-signal bg-signal text-white px-4 py-3">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-hivis" aria-hidden />
          <div className="min-w-0 text-sm">
            <strong className="block font-display text-base uppercase tracking-wide">
              {liveAlert.title}
            </strong>
            {liveAlert.body ? <span className="block opacity-95">{liveAlert.body}</span> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={alertHref(liveAlert, staff)}
            onClick={() => setLiveAlert(null)}
            className="rounded-lg bg-hivis px-3 py-1.5 text-sm font-bold text-ink hover:bg-hivis-deep"
          >
            Review now
          </Link>
          <button
            type="button"
            onClick={() => setLiveAlert(null)}
            aria-label="Dismiss live alert"
            className="rounded-lg p-1.5 hover:bg-white/15"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
