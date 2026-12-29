"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { recordEquipmentUpdate, reportEquipmentFault } from "@/app/actions-equipment";
import type { Equipment } from "@/lib/types";

export function FaultReportForm({ equipment }: { equipment: Equipment }) {
  return (
    <ActionForm
      action={reportEquipmentFault}
      resetOnSuccess
      offlineQueue={{
        kind: "equipment_fault",
        summary: () => `Equipment fault · ${equipment.name} (${equipment.asset_code})`,
      }}
    >
      <input type="hidden" name="id" value={equipment.id} />
      <Field label="What is wrong with this equipment?" htmlFor="fault-note">
        <textarea
          id="fault-note"
          name="note"
          rows={3}
          minLength={5}
          required
          className={inputCls}
          placeholder="Describe the fault, leak, warning light or damage."
        />
      </Field>
      <Field label="Current location on site" htmlFor="fault-location">
        <input
          id="fault-location"
          name="location"
          defaultValue={equipment.location ?? ""}
          className={inputCls}
          placeholder="e.g. Basement ramp, East yard"
        />
      </Field>
      <label className="flex min-h-12 items-center gap-3 rounded-lg border border-signal/30 bg-signal-tint/50 px-3 py-2">
        <input type="checkbox" name="out_of_service" className="size-6 accent-ink" />
        <span className="font-semibold">Mark out of service (unsafe or completely unusable)</span>
      </label>
      <Field label="Photo of fault (optional)" htmlFor="fault-photo" hint="JPEG, PNG, WebP or HEIC, up to 8 MB.">
        <input id="fault-photo" name="photo" type="file" accept="image/*" capture="environment" className={`${inputCls} py-3`} />
      </Field>
      <SubmitButton variant="danger" pending="Reporting fault…">Report fault</SubmitButton>
    </ActionForm>
  );
}

export function StaffEquipmentUpdateForm({
  equipment,
  members,
}: {
  equipment: Equipment;
  members: { id: string; full_name: string; role: string }[];
}) {
  return (
    <ActionForm action={recordEquipmentUpdate} resetOnSuccess>
      <input type="hidden" name="id" value={equipment.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Log type" htmlFor="upd-kind">
          <select id="upd-kind" name="kind" defaultValue="usage" className={inputCls}>
            <option value="usage">Usage / check-out</option>
            <option value="maintenance">Maintenance / inspection</option>
            <option value="status_change">Status change</option>
          </select>
        </Field>
        <Field label="New status" htmlFor="upd-status">
          <select id="upd-status" name="status" defaultValue={equipment.status} className={inputCls}>
            <option value="available">Available</option>
            <option value="in_use">In use</option>
            <option value="under_maintenance">Under maintenance</option>
            <option value="out_of_service">Out of service</option>
          </select>
        </Field>
        <Field label="Location or work area" htmlFor="upd-location">
          <input
            id="upd-location"
            name="location"
            defaultValue={equipment.location ?? ""}
            className={inputCls}
            placeholder="e.g. Core, Level 0"
          />
        </Field>
        <Field label="Responsible operator" htmlFor="upd-operator">
          <select id="upd-operator" name="operator_id" defaultValue={equipment.operator_id ?? ""} className={inputCls}>
            <option value="">None</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.full_name}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Usage or maintenance note" htmlFor="upd-note">
        <textarea
          id="upd-note"
          name="note"
          rows={3}
          minLength={3}
          required
          className={inputCls}
          placeholder="Record work performed, hours, service check or handover note."
        />
      </Field>
      <Field label="Photo (optional)" htmlFor="upd-photo" hint="JPEG, PNG, WebP or HEIC, up to 8 MB.">
        <input id="upd-photo" name="photo" type="file" accept="image/*" capture="environment" className={`${inputCls} py-3`} />
      </Field>
      <SubmitButton pending="Saving…">Save status & log</SubmitButton>
    </ActionForm>
  );
}
