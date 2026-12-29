import type { Metadata } from "next";
import Link from "next/link";
import { getCtx, isStaff } from "@/lib/auth";
import { db } from "@/lib/supabase";
import type { Equipment, EquipmentStatus } from "@/lib/types";
import {
  Badge, Card, Empty, EquipmentBadge, IconDot, LinkButton, PageHeader, Stat, btn, inputCls,
} from "@/components/ui";
import { Wrench } from "lucide-react";

export const metadata: Metadata = { title: "Equipment" };

type SP = Promise<{ q?: string; status?: string; category?: string }>;

const VALID_STATUSES: EquipmentStatus[] = ["available", "in_use", "under_maintenance", "out_of_service"];

export default async function EquipmentPage({ searchParams }: { searchParams: SP }) {
  const ctx = await getCtx();
  const staff = isStaff(ctx.role);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const status = VALID_STATUSES.includes(sp.status as EquipmentStatus) ? (sp.status as EquipmentStatus) : "";
  const category = (sp.category ?? "").trim();

  const supabase = await db();
  const { data } = await supabase
    .from("equipment_view")
    .select("*")
    .order("status", { ascending: true })
    .order("name", { ascending: true });
  const all = (data as Equipment[] | null) ?? [];
  const categories = [...new Set(all.map((e) => e.category))].sort();

  const filtered = all.filter(
    (e) =>
      (!status || e.status === status) &&
      (!category || e.category === category) &&
      (!q ||
        e.name.toLowerCase().includes(q) ||
        e.asset_code.toLowerCase().includes(q) ||
        (e.location ?? "").toLowerCase().includes(q) ||
        (e.operator_name ?? "").toLowerCase().includes(q)),
  );

  const count = (s: EquipmentStatus) => all.filter((e) => e.status === s).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Equipment"
        subtitle="Check where site machinery and tools are, whether they are available, or report a fault."
        actions={
          <>
            {staff ? (
              <>
                <a href="/api/export?type=equipment" className={btn.ghost}>Export CSV</a>
                <LinkButton href="/equipment/new" variant="primary">Add equipment</LinkButton>
              </>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat value={count("available")} name="Available" tone="go" />
        <Stat value={count("in_use")} name="In use" />
        <Stat value={count("under_maintenance")} name="Under maintenance" tone={count("under_maintenance") ? "wait" : undefined} />
        <Stat value={count("out_of_service")} name="Out of service" tone={count("out_of_service") ? "signal" : undefined} />
      </div>

      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="q" className="mb-1 block font-semibold">Search name, ID or area</label>
          <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="e.g. Crane, EQ-01, Basement" className={inputCls} />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block font-semibold">Status</label>
          <select id="status" name="status" defaultValue={status} className={inputCls}>
            <option value="">All statuses</option>
            <option value="available">Available</option>
            <option value="in_use">In use</option>
            <option value="under_maintenance">Under maintenance</option>
            <option value="out_of_service">Out of service</option>
          </select>
        </div>
        {categories.length > 1 ? (
          <div>
            <label htmlFor="category" className="mb-1 block font-semibold">Category</label>
            <select id="category" name="category" defaultValue={category} className={inputCls}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        ) : null}
        <button className={btn.dark}>Filter</button>
        {q || status || category ? <Link href="/equipment" className={btn.ghost}>Reset</Link> : null}
      </form>

      {filtered.length === 0 ? (
        <Empty
          title={all.length ? "No equipment matches" : "No equipment registered yet"}
          action={staff && !all.length ? <LinkButton href="/equipment/new" variant="primary">Add the first equipment item</LinkButton> : undefined}
        >
          {all.length
            ? "Try a different search or clear the status filter."
            : "Engineers and managers can register site machinery, vehicles and tools here."}
        </Empty>
      ) : (
        <div className="grid gap-3">
          {filtered.map((e) => {
            const dotTone =
              e.status === "out_of_service"
                ? "signal"
                : e.status === "under_maintenance"
                  ? "wait"
                  : e.status === "available"
                    ? "go"
                    : "steel";
            return (
              <Card key={e.id} urgent={e.status === "out_of_service"}>
                <Link href={`/equipment/${e.id}`} className="-m-2 flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-concrete/50">
                  <IconDot tone={dotTone}><Wrench /></IconDot>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-lg leading-snug">
                        {e.name} <Badge tone="neutral">{e.asset_code}</Badge>
                      </span>
                      <EquipmentBadge status={e.status} />
                    </div>
                    <p className="mt-1 text-ink-soft">
                      {e.category}
                      {e.location ? ` · Area: ${e.location}` : ""}
                      {e.operator_name ? ` · Operator: ${e.operator_name}` : ""}
                    </p>
                    {e.notes ? <p className="mt-1 text-sm text-ink-soft line-clamp-2">{e.notes}</p> : null}
                  </div>
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
