"use client";

import { useState, useSyncExternalStore } from "react";
import { btn, Card, inputCls, Notice, SectionTitle } from "@/components/ui";

interface Wallpaper { id: string; name: string; css: string }
const KEY = "csm-wallpaper";

const PRESETS: Wallpaper[] = [
  { id: "default", name: "Default (light concrete)", css: "#eaf0f1" },
  { id: "white", name: "White", css: "#f8f9fb" },
  { id: "navy", name: "Navy gradient", css: "linear-gradient(160deg,#1f3a68 0%,#0d1b33 100%)" },
  { id: "slate", name: "Slate gradient", css: "linear-gradient(160deg,#cfd8e3 0%,#8fa1b8 100%)" },
  { id: "sand", name: "Sand", css: "linear-gradient(160deg,#f1ebe0 0%,#d9cdb6 100%)" },
  { id: "forest", name: "Forest", css: "linear-gradient(160deg,#2f5d50 0%,#16302a 100%)" },
  { id: "graphite", name: "Graphite", css: "linear-gradient(160deg,#4a5260 0%,#22262e 100%)" },
  {
    id: "blueprint", name: "Blueprint grid",
    css: "linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px),#1d4377",
  },
];

function read(): { id: string; css: string } | null {
  try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; }
}

const subscribe = () => () => {};

function apply(w: { id: string; css: string } | null): boolean {
  const el = document.documentElement;
  if (!w || w.id === "default") {
    el.style.background = "";
    el.removeAttribute("data-wallpaper");
    try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    return true;
  }
  el.style.background = w.css;
  el.setAttribute("data-wallpaper", "1");
  try { localStorage.setItem(KEY, JSON.stringify(w)); return true; } catch { return false; }
}

/** Shrinks a picture so it fits in browser storage. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

export function WallpaperSettings() {
  // the saved choice lives in this browser; the server render always shows "default"
  const saved = useSyncExternalStore(subscribe, () => read()?.id ?? "default", () => "default");
  const [picked, setPicked] = useState<string | null>(null);
  const current = picked ?? saved;
  const setCurrent = setPicked;
  const [color, setColor] = useState("#dfe6ee");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  function choose(w: { id: string; css: string }, text: string) {
    if (apply(w)) { setCurrent(w.id); setMsg({ kind: "success", text }); }
    else setMsg({ kind: "error", text: "This browser would not save the choice (storage is blocked or full). It applies until you close the page." });
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setMsg({ kind: "error", text: "Choose a picture file (JPG, PNG or WebP)." }); return; }
    try {
      const data = await shrink(file);
      choose({ id: "image", css: `linear-gradient(rgba(255,255,255,.15),rgba(255,255,255,.15)),url("${data}") center / cover no-repeat fixed` }, "Your picture is now the wallpaper.");
    } catch {
      setMsg({ kind: "error", text: "That picture could not be read. Try another file." });
    }
  }

  return (
    <>
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
      <Card>
        <SectionTitle>Wallpapers</SectionTitle>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PRESETS.map((w) => (
            <li key={w.id}>
              <button
                type="button" aria-pressed={current === w.id}
                onClick={() => choose(w, `Wallpaper changed to “${w.name}”.`)}
                className={`w-full rounded-md border p-1.5 text-left ${current === w.id ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/60"}`}
              >
                <span className="block h-16 rounded border border-line" style={{ background: w.css, backgroundSize: w.id === "blueprint" ? "16px 16px, 16px 16px, auto" : undefined }} aria-hidden />
                <span className="mt-1.5 block text-sm font-semibold leading-tight">{w.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>Your own colour</SectionTitle>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="wp-color" className="font-semibold">Pick a colour</label>
          <input id="wp-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-12 w-20 cursor-pointer rounded-md border border-line bg-white p-1" />
          <button type="button" className={btn.dark} onClick={() => choose({ id: "color", css: color }, "Your colour is now the wallpaper.")}>Use this colour</button>
        </div>
      </Card>

      <Card>
        <SectionTitle>Your own picture</SectionTitle>
        <p className="mb-3 text-ink-soft">The picture stays on this device; it is not uploaded to the server. Large pictures are reduced to fit.</p>
        <label htmlFor="wp-file" className="mb-1 block font-semibold">Choose a picture</label>
        <input id="wp-file" type="file" accept="image/*" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} className={inputCls} />
      </Card>

      <button type="button" className={btn.ghost} onClick={() => choose({ id: "default", css: "" }, "Wallpaper reset to the default.")}>Reset to default</button>
    </>
  );
}
