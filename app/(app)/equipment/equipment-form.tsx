"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import type { FormState } from "@/lib/errors";
import type { Equipment } from "@/lib/types";

const CATEGORIES = [
  "Heavy machinery",
  "Lifting & cranes",
  "Concrete & earthworks",
  "Power & generators",
  "Scaffolding & access",
  "Surveying & tools",
];

export function EquipmentForm({
  action,
  members,
  equipment,
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  members?: { id: string; full_name: string; role: string }[];
  equipment?: Equipment;
  submitLabel: string;
}) {
  return (
    <ActionForm action={action}>
      {equipment ? <input type="hidden" name="id" value={equipment.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Equipment name" htmlFor="eq-name">
          <input
            id="eq-name"
            name="name"
            defaultValue={equipment?.name ?? ""}
            className={inputCls}
            placeholder="e.g. Tower Crane TC-01, Concrete Mixer"
            required
          />
        </Field>
        <Field label="Identification / asset number" htmlFor="eq-code">
          <input
            id="eq-code"
            name="asset_code"
            defaultValue={equipment?.asset_code ?? ""}
            className={inputCls}
            placeholder="e.g. EQ-CRN-01"
            required
          />
        </Field>
        <Field label="Category" htmlFor="eq-cat">
          <input
            id="eq-cat"
            name="category"
            list="equipment-categories"
            defaultValue={equipment?.category ?? CATEGORIES[0]}
            className={inputCls}
            required
          />
          <datalist id="equipment-categories">
            {CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Location or assigned work area" htmlFor="eq-loc">
          <input
            id="eq-loc"
            name="location"
            defaultValue={equipment?.location ?? ""}
            className={inputCls}
            placeholder="e.g. Basement slab, North yard"
          />
        </Field>
      </div>

      {!equipment && members ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Initial status" htmlFor="eq-status">
            <select id="eq-status" name="status" defaultValue="available" className={inputCls}>
              <option value="available">Available</option>
              <option value="in_use">In use</option>
              <option value="under_maintenance">Under maintenance</option>
              <option value="out_of_service">Out of service</option>
            </select>
          </Field>
          <Field label="Responsible operator (optional)" htmlFor="eq-operator">
            <select id="eq-operator" name="operator_id" defaultValue="" className={inputCls}>
              <option value="">None</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
          </Field>
        </div>
      ) : null}

      <Field label="Notes (optional)" htmlFor="eq-notes">
        <textarea
          id="eq-notes"
          name="notes"
          rows={2}
          defaultValue={equipment?.notes ?? ""}
          className={inputCls}
          placeholder="Inspection due dates, capacity, special instructions"
        />
      </Field>
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
