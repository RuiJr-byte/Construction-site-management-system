"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, inputCls } from "@/components/ui";
import { resetMemberPassword, updateMember } from "@/app/actions-admin";
import type { Profile, Role } from "@/lib/types";

export function EditUserForm({ profile, role, self }: { profile: Profile; role: Role; self: boolean }) {
  return (
    <ActionForm action={updateMember}>
      <input type="hidden" name="user_id" value={profile.id} />
      <Field label="Full name" htmlFor="full_name"><input id="full_name" name="full_name" defaultValue={profile.full_name} className={inputCls} required /></Field>
      <p className="text-sm text-ink-soft">Email: <strong>{profile.email}</strong></p>
      <Field label="Employee ID" htmlFor="employee_id"><input id="employee_id" name="employee_id" defaultValue={profile.employee_id ?? ""} className={inputCls} /></Field>
      <Field label="Phone" htmlFor="phone"><input id="phone" name="phone" defaultValue={profile.phone ?? ""} className={inputCls} /></Field>
      <Field label="Role" htmlFor="role" hint={self ? "You cannot remove your own manager access." : undefined}>
        <select id="role" name="role" defaultValue={role} className={inputCls}>
          <option value="worker">Construction worker</option>
          <option value="engineer">Site engineer or supervisor</option>
          <option value="manager">Project manager</option>
        </select>
      </Field>
      <Field label="Account" htmlFor="status" hint="A deactivated person can no longer sign in. Their records are kept.">
        <select id="status" name="status" defaultValue={profile.status} className={inputCls}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </Field>
      <SubmitButton>Save user</SubmitButton>
    </ActionForm>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  return (
    <ActionForm action={resetMemberPassword} resetOnSuccess>
      <input type="hidden" name="user_id" value={userId} />
      <Field label="New temporary password" htmlFor="password" hint="At least 8 characters.">
        <input id="password" name="password" type="text" minLength={8} className={inputCls} autoComplete="off" required />
      </Field>
      <SubmitButton variant="ghost" confirm="Change this person's password now?">Set new password</SubmitButton>
    </ActionForm>
  );
}
