import type { Metadata } from "next";
import QRCode from "qrcode";
import { getCtx } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { fmtDateTime, localInputPlusDays, nowLocalInput } from "@/lib/format";
import { Badge, Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { CreateQrForm, PrintButton, QrToggle, ValidityForm } from "./qr-forms";

export const metadata: Metadata = { title: "QR codes" };

interface Qr { id: string; label: string; code_value: string; active: boolean; created_at: string; deactivated_at: string | null; valid_from: string | null; valid_until: string | null }

export default async function QrPage() {
  const ctx = await getCtx();
  const supabase = await db();
  const { data } = await supabase.from("qr_codes").select("*").order("created_at", { ascending: false });
  const codes = (data as Qr[] | null) ?? [];
  const images = await Promise.all(codes.map((c) => QRCode.toDataURL(c.code_value, { width: 480, margin: 2, errorCorrectionLevel: "M" })));

  const tz = ctx.project.timezone;
  const presets = { now: nowLocalInput(tz), today: localInputPlusDays(tz, 0, true), week: localInputPlusDays(tz, 7, true), month: localInputPlusDays(tz, 30, true) };
  const nowMs = new Date().getTime();
  const status = (c: Qr): { tone: "go" | "wait" | "neutral" | "signal"; text: string } => {
    if (!c.active) return { tone: "neutral", text: "Deactivated" };
    if (c.valid_from && new Date(c.valid_from).getTime() > nowMs) return { tone: "wait", text: "Scheduled" };
    if (c.valid_until && new Date(c.valid_until).getTime() < nowMs) return { tone: "signal", text: "Expired" };
    return { tone: "go", text: "Active" };
  };
  // input value (project time zone) for the "change validity" form
  const toInput = (iso: string | null) => {
    if (!iso) return "";
    return new Intl.DateTimeFormat("sv-SE", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(" ", "T");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Site QR codes" subtitle="Print a code and place it at the entrance. Workers scan it to check in and out." />
      <Card className="no-print">
        <SectionTitle>Create a new code</SectionTitle>
        <CreateQrForm presets={presets} />
        <p className="mt-3 text-sm text-ink-soft">To replace a lost or copied code, create a new one and deactivate the old one. Scans of a deactivated code are rejected. A code with a validity period only accepts check-ins inside that period; people already on site can still check out.</p>
      </Card>
      {codes.length === 0 ? (
        <Empty title="No QR code yet">Create one so workers can check in.</Empty>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {codes.map((c, i) => (
            <Card key={c.id} className={c.active ? "" : "no-print opacity-70"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold">{c.label}</h2>
                <Badge tone={status(c).tone}>{status(c).text}</Badge>
              </div>
              <p className="text-sm text-ink-soft">{ctx.project.name} · created {fmtDateTime(c.created_at, tz)}</p>
              <p className="text-sm font-semibold">
                {c.valid_from || c.valid_until
                  ? `Valid ${c.valid_from ? `from ${fmtDateTime(c.valid_from, tz)}` : "immediately"} ${c.valid_until ? `until ${fmtDateTime(c.valid_until, tz)}` : "with no end date"}`
                  : "No time limit"}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={images[i]} alt={`QR code for ${c.label}`} className="mx-auto my-3 size-64 max-w-full rounded-md border border-ink bg-white" />
              <p className="text-center">Code: <code className="font-bold tracking-wider">{c.code_value}</code></p>
              <div className="no-print mt-3 flex flex-wrap gap-2">
                {c.active ? <PrintButton /> : null}
                <QrToggle id={c.id} active={c.active} />
              </div>
              <ValidityForm id={c.id} presets={presets} from={toInput(c.valid_from)} until={toInput(c.valid_until)} />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
