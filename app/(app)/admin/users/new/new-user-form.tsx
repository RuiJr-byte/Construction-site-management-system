"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { btn, Field, inputCls } from "@/components/ui";
import { createMember } from "@/app/actions-admin";

function tempPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function NewUserForm() {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  return (
    <ActionForm action={createMember} resetOnSuccess>
      <Field label="Full name" htmlFor="full_name"><input id="full_name" name="full_name" className={inputCls} required /></Field>
      <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" className={inputCls} autoComplete="off" required /></Field>
      <Field label="Employee ID" htmlFor="employee_id" hint="Optional. People can sign in with it instead of the email.">
        <input id="employee_id" name="employee_id" className={inputCls} />
      </Field>
      <Field label="Phone" htmlFor="phone"><input id="phone" name="phone" type="tel" className={inputCls} /></Field>
      <Field label="Role" htmlFor="role">
        <select id="role" name="role" defaultValue="worker" className={inputCls}>
          <option value="worker">Construction worker</option>
          <option value="engineer">Site engineer or supervisor</option>
          <option value="manager">Project manager</option>
        </select>
      </Field>
      <Field label="Temporary password" htmlFor="password" hint="At least 8 characters. Give it to the person; they can change it in their profile.">
        <div className="flex gap-2">
          <input id="password" name="password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
            className={inputCls} minLength={8} autoComplete="new-password" required />
          <button type="button" className={btn.ghost} onClick={() => { setPassword(tempPassword()); setShow(true); }}>Generate</button>
        </div>
        <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-5 accent-ink" /> Show password</label>
      </Field>
      <SubmitButton pending="Creating…">Create account</SubmitButton>
    </ActionForm>
  );
}
