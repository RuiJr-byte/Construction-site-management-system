import type { SyncStatus } from "@/lib/types";

export type OutboxKind = "safety_report" | "progress_update" | "equipment_fault";

export interface StoredFile {
  name: string;
  type: string;
  bytes: ArrayBuffer;
}

export interface OutboxItem {
  id: string;
  kind: OutboxKind;
  summary: string;
  fields: Record<string, string>;
  photo: StoredFile | null;
  syncStatus: SyncStatus;
  lastError: string | null;
  createdAt: string;
}

const DB_NAME = "csm-offline-outbox-v1";
const STORE = "items";
export const OUTBOX_EVENT = "csm-outbox-changed";

function notify() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OUTBOX_EVENT));
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listOutbox(): Promise<OutboxItem[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result as OutboxItem[]) ?? [];
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

async function putOutboxItem(item: OutboxItem): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notify();
}

export async function removeOutboxItem(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notify();
}

export async function enqueueFormSubmission(
  kind: OutboxKind,
  summary: string,
  fd: FormData,
  photoField = "photo",
): Promise<OutboxItem> {
  const fields: Record<string, string> = {};
  let photo: StoredFile | null = null;

  for (const [k, v] of fd.entries()) {
    if (k === photoField && v instanceof File && v.size > 0) {
      photo = {
        name: v.name,
        type: v.type || "image/jpeg",
        bytes: await v.arrayBuffer(),
      };
    } else if (typeof v === "string") {
      fields[k] = v;
    }
  }

  const item: OutboxItem = {
    id: crypto.randomUUID(),
    kind,
    summary,
    fields,
    photo,
    syncStatus: "saved",
    lastError: null,
    createdAt: new Date().toISOString(),
  };
  await putOutboxItem(item);
  return item;
}

export async function syncOutboxItem(item: OutboxItem): Promise<{ ok: boolean; error?: string }> {
  await putOutboxItem({ ...item, syncStatus: "pending", lastError: null });
  try {
    const fd = new FormData();
    fd.set("outbox_kind", item.kind);
    for (const [k, v] of Object.entries(item.fields)) fd.set(k, v);
    if (item.photo) {
      const file = new File([item.photo.bytes], item.photo.name, { type: item.photo.type });
      fd.set("photo", file);
    }

    const res = await fetch("/api/offline-sync", { method: "POST", body: fd });
    const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };

    if (!res.ok || !payload.ok) {
      const errMsg = payload.error ?? `Upload failed (HTTP ${res.status}). Check the details and retry.`;
      await putOutboxItem({ ...item, syncStatus: "saved", lastError: errMsg });
      return { ok: false, error: errMsg };
    }

    await putOutboxItem({ ...item, syncStatus: "synchronized", lastError: null });
    // Keep "Synchronized" visible briefly so the user sees confirmation, then clean up
    setTimeout(() => {
      removeOutboxItem(item.id).catch(() => {});
    }, 5000);
    return { ok: true };
  } catch {
    await putOutboxItem({
      ...item,
      syncStatus: "saved",
      lastError: "Still offline or weak signal. Will retry when connected.",
    });
    return { ok: false, error: "Network unreachable" };
  }
}
