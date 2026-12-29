"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Trash2, WifiOff } from "lucide-react";
import {
  listOutbox,
  OUTBOX_EVENT,
  removeOutboxItem,
  syncOutboxItem,
  type OutboxItem,
} from "@/lib/offline-outbox";
import { SyncBadge, btn } from "@/components/ui";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function OfflineBar() {
  const router = useRouter();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const [items, setItems] = useState<OutboxItem[]>([]);
  const syncingRef = useRef(false);

  const reload = useCallback(async () => {
    const all = await listOutbox().catch(() => []);
    setItems(all);
  }, []);

  const syncAll = useCallback(async () => {
    if (syncingRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    syncingRef.current = true;
    try {
      const current = await listOutbox().catch(() => []);
      let anySynced = false;
      for (const item of current) {
        if (item.syncStatus === "synchronized") continue;
        const res = await syncOutboxItem(item);
        if (res.ok) anySynced = true;
      }
      await reload();
      if (anySynced) router.refresh();
    } finally {
      syncingRef.current = false;
    }
  }, [reload, router]);

  useEffect(() => {
    let cancelled = false;
    listOutbox()
      .then((all) => {
        if (!cancelled) setItems(all);
      })
      .catch(() => {});

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onOnline = () => {
      syncAll();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener(OUTBOX_EVENT, reload);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener(OUTBOX_EVENT, reload);
    };
  }, [reload, syncAll]);

  if (online && items.length === 0) return null;

  return (
    <div className="no-print border-b border-line bg-wait-tint/90 px-4 py-3 text-ink">
      <div className="mx-auto max-w-6xl space-y-2.5">
        {!online ? (
          <div className="flex items-start gap-2.5" role="status">
            <WifiOff className="mt-0.5 size-5 shrink-0 text-wait" aria-hidden />
            <p className="text-sm font-medium">
              <strong>Offline — no internet connection.</strong> Hazard reports, progress updates and equipment fault
              reports can be saved temporarily on this device and synchronized once signal returns. QR attendance scans
              require a live server connection.
            </p>
          </div>
        ) : null}

        {items.length > 0 ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold uppercase tracking-wide">
                Device sync queue ({items.length})
              </p>
              {online && items.some((i) => i.syncStatus !== "synchronized") ? (
                <button
                  type="button"
                  onClick={() => syncAll()}
                  className={`${btn.dark} !min-h-9 !px-3 !py-1.5 !text-sm`}
                >
                  <RefreshCw className="size-4" aria-hidden />
                  <span>Synchronize all now</span>
                </button>
              ) : null}
            </div>
            <ul className="space-y-1.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink/15 bg-paper px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold">{item.summary}</span>
                    {item.lastError ? (
                      <span className="block text-signal">{item.lastError}</span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SyncBadge status={item.syncStatus} />
                    {online && item.syncStatus !== "synchronized" ? (
                      <button
                        type="button"
                        onClick={() => syncOutboxItem(item).then((r) => { if (r.ok) router.refresh(); })}
                        className="font-semibold text-steel underline underline-offset-4"
                      >
                        Retry
                      </button>
                    ) : null}
                    {item.syncStatus !== "pending" ? (
                      <button
                        type="button"
                        onClick={() => removeOutboxItem(item.id)}
                        aria-label="Discard queued item"
                        className="inline-flex items-center gap-1 text-ink-soft hover:text-signal"
                      >
                        <Trash2 className="size-4" aria-hidden />
                        <span>Discard</span>
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
