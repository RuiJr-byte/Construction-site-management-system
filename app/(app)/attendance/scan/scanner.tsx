"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { btn, inputCls, Notice, SyncBadge } from "@/components/ui";
import { recordScan, type ScanResult } from "@/app/actions-attendance";
import type { AttendanceEvent } from "@/lib/types";

type CameraState = "idle" | "starting" | "on" | "denied" | "unavailable";

const TITLES: Record<string, string> = {
  invalid_code: "This QR code is not valid",
  qr_expired: "This QR code has expired",
  qr_not_yet_valid: "This QR code is not valid yet",
  duplicate: "Already checked in",
  no_check_in: "You are not checked in",
};

export function Scanner({
  suggested, timezone,
}: { suggested: AttendanceEvent; timezone: string }) {
  const [event, setEvent] = useState<AttendanceEvent>(suggested);
  const [camera, setCamera] = useState<CameraState>("idle");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [lastCode, setLastCode] = useState("");
  const [manual, setManual] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef<number | null>(null);
  const handling = useRef(false);
  const eventRef = useRef(event);
  useEffect(() => { eventRef.current = event; }, [event]);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const submit = useCallback(async (code: string) => {
    if (handling.current) return;
    handling.current = true;
    setBusy(true);
    setLastCode(code);
    try {
      setResult(await recordScan(code, eventRef.current));
    } catch {
      // Network failure: nothing was recorded, and we say so (never a false "confirmed").
      setResult({ ok: false, code: "network", error: "Could not reach the server, so NOTHING was recorded. Check your connection and scan again." });
    } finally {
      setBusy(false);
      handling.current = false;
    }
  }, []);

  // The scan loop reads the latest handlers through a ref so it can schedule itself.
  const loop = useRef<() => void>(() => {});
  useEffect(() => {
    loop.current = () => {
      const v = video.current, c = canvas.current;
      if (!v || !c || !stream.current) return;
      if (v.readyState === v.HAVE_ENOUGH_DATA && !handling.current) {
        const w = v.videoWidth, h = v.videoHeight;
        c.width = w; c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, w, h);
          const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
          if (found?.data) {
            stop();
            setCamera("idle");
            void submit(found.data);
            return;
          }
        }
      }
      raf.current = requestAnimationFrame(() => loop.current());
    };
  }, [stop, submit]);

  async function start() {
    setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) { setCamera("unavailable"); return; }
    setCamera("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      stream.current = s;
      setCamera("on");
      // wait for the <video> element to exist
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
          raf.current = requestAnimationFrame(() => loop.current());
        }
      });
    } catch (e) {
      const name = (e as DOMException)?.name;
      setCamera(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
    }
  }

  const label = event === "check_in" ? "Check in" : "Check out";
  const done = result?.ok ? result : null;

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 font-semibold">What do you want to do?</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {(["check_in", "check_out"] as const).map((e) => (
            <button
              key={e} type="button" role="radio" aria-checked={event === e}
              onClick={() => { setEvent(e); setResult(null); }}
              className={`${event === e ? btn.primary : btn.ghost} min-h-16 text-lg`}
            >
              {e === "check_in" ? "Check in" : "Check out"}
            </button>
          ))}
        </div>
      </fieldset>

      {done ? (
        <div className="pop-in rounded-lg border border-go bg-go-tint p-4" role="status">
          <p className="font-display text-2xl font-bold">
            {done.event === "check_in" ? "Checked in" : "Checked out"} at{" "}
            {new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: timezone }).format(new Date(done.time))}
          </p>
          <p className="mt-1">Recorded by the server on {new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: timezone }).format(new Date(done.time))}.</p>
          <div className="mt-2"><SyncBadge status={done.sync} /></div>
        </div>
      ) : null}

      {result && !result.ok ? (
        <Notice kind="error">
          <p className="font-semibold">{(result.code && TITLES[result.code]) ?? "Not recorded"}</p>
          <p>{result.error}</p>
          {result.code === "network" ? (
            <button type="button" className={`${btn.dark} mt-3`} onClick={() => lastCode && void submit(lastCode)}>Try again</button>
          ) : (
            <p className="mt-1 text-sm">Nothing was recorded. If this is a mistake, <a className="font-semibold underline underline-offset-4" href="/attendance/correct">request a correction</a>.</p>
          )}
        </Notice>
      ) : null}

      {camera === "on" ? (
        <div className="overflow-hidden rounded-lg border border-ink bg-ink">
          <video ref={video} muted playsInline className="aspect-square w-full object-cover" aria-label="Camera view" />
          <canvas ref={canvas} className="hidden" />
          <p className="bg-ink p-2 text-center text-paper">Point the camera at the site QR code to {label.toLowerCase()}.</p>
        </div>
      ) : null}

      {camera === "denied" ? (
        <Notice kind="warn">
          <p className="font-semibold">The camera is blocked.</p>
          <p>Allow the camera for this site in your browser settings and try again, or type the code printed under the QR code below.</p>
        </Notice>
      ) : null}
      {camera === "unavailable" ? (
        <Notice kind="warn">
          <p className="font-semibold">No camera could be used on this device.</p>
          <p>Type the code printed under the QR code below.</p>
        </Notice>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {camera === "on" ? (
          <button type="button" className={btn.ghost} onClick={() => { stop(); setCamera("idle"); }}>Stop camera</button>
        ) : (
          <button type="button" className={`${btn.primary} min-h-16 w-full text-lg sm:w-auto`} onClick={start} disabled={busy || camera === "starting"}>
            {busy ? "Recording…" : camera === "starting" ? "Starting camera…" : `Scan QR code to ${label.toLowerCase()}`}
          </button>
        )}
      </div>

      <form
        className="space-y-2 border-t border-line pt-4"
        onSubmit={(e) => { e.preventDefault(); if (manual.trim()) void submit(manual.trim()); }}
      >
        <label htmlFor="manual" className="block font-semibold">Camera not working? Type the code</label>
        <div className="flex gap-2">
          <input
            id="manual" value={manual} onChange={(e) => setManual(e.target.value)} className={inputCls}
            placeholder="CSM-XXXXXXXXXXXXXXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          />
          <button className={btn.dark} disabled={busy || !manual.trim()}>{label}</button>
        </div>
      </form>
    </div>
  );
}
