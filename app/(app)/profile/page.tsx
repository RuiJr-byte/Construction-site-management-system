import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { roleLabel } from "@/lib/nav";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, PageHeader, SectionTitle, inputCls } from "@/components/ui";
import { changePassword, updateProfile } from "@/app/actions-profile";
import { signOut } from "@/app/actions-auth";

export const metadata: Metadata = { title: "Profile and help" };

export default async function ProfilePage() {
  const { profile, project, role } = await getCtx();
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

  return (
    <div className="space-y-5">
      <PageHeader title="Profile and help" />

      <Card>
        <SectionTitle>Your details</SectionTitle>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div><dt className="text-sm text-ink-soft">Name</dt><dd className="font-semibold">{profile.full_name}</dd></div>
          <div><dt className="text-sm text-ink-soft">Employee ID</dt><dd className="font-semibold">{profile.employee_id ?? "-"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Role</dt><dd className="font-semibold">{roleLabel[role]}</dd></div>
          <div><dt className="text-sm text-ink-soft">Project</dt><dd className="font-semibold">{project.name}</dd></div>
          <div><dt className="text-sm text-ink-soft">Email</dt><dd className="font-semibold break-all">{profile.email}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-ink-soft">Name, employee ID and role are changed by your project manager.</p>
      </Card>

      <Card>
        <SectionTitle>Contact and notifications</SectionTitle>
        <ActionForm action={updateProfile}>
          <Field label="Phone number" htmlFor="phone">
            <input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} className={inputCls} autoComplete="tel" />
          </Field>
          <fieldset className="space-y-2">
            <legend className="mb-1 font-semibold">Send me notifications about</legend>
            {[
              ["notify_safety", "Safety reports and status changes", profile.notify_safety],
              ["notify_activities", "Assignments, deadlines and delays", profile.notify_activities],
              ["notify_attendance", "Attendance corrections", profile.notify_attendance],
            ].map(([name, text, on]) => (
              <label key={String(name)} className="flex min-h-12 items-center gap-3">
                <input type="checkbox" name={String(name)} defaultChecked={Boolean(on)} className="size-6 accent-ink" />
                <span>{String(text)}</span>
              </label>
            ))}
            <p className="text-sm text-ink-soft">Urgent safety alerts cannot be switched off.</p>
          </fieldset>
          <SubmitButton>Save profile</SubmitButton>
        </ActionForm>
      </Card>

      <Card>
        <SectionTitle>Change password</SectionTitle>
        <ActionForm action={changePassword} resetOnSuccess>
          <Field label="Current password" htmlFor="current">
            <input id="current" name="current" type="password" className={inputCls} autoComplete="current-password" required />
          </Field>
          <Field label="New password" htmlFor="password" hint="At least 8 characters.">
            <input id="password" name="password" type="password" minLength={8} className={inputCls} autoComplete="new-password" required />
          </Field>
          <Field label="Repeat the new password" htmlFor="confirm">
            <input id="confirm" name="confirm" type="password" minLength={8} className={inputCls} autoComplete="new-password" required />
          </Field>
          <SubmitButton pending="Changing…">Change password</SubmitButton>
        </ActionForm>
      </Card>

      <Card>
        <SectionTitle>Help</SectionTitle>
        <div className="space-y-4">
          <section>
            <h3 className="font-semibold">How do I check in or out?</h3>
            <p className="text-ink-soft">
              Open <Link href="/attendance/scan" className="font-semibold underline underline-offset-4">Scan QR</Link>, choose check in or check out,
              allow the camera and point it at the site QR code. The screen shows the time that was recorded. If the camera does not work,
              type the code printed under the QR code. If a scan fails or you forgot to scan, send a correction request from{" "}
              <Link href="/attendance" className="font-semibold underline underline-offset-4">My attendance</Link>.
            </p>
          </section>
          <section>
            <h3 className="font-semibold">How do I report a hazard?</h3>
            <p className="text-ink-soft">
              Open <Link href="/safety/new" className="font-semibold underline underline-offset-4">Report a hazard</Link>, say what and where, choose how serious it is and add a photo if you can.
              You get a reference number and a notification each time the status changes. High and critical reports alert the supervisors immediately.
              <strong> Reporting does not make the area safe. Keep clear of the danger and follow site procedures.</strong>
            </p>
          </section>
          {role !== "worker" ? (
            <section>
              <h3 className="font-semibold">How do I update progress?</h3>
              <p className="text-ink-soft">
                Open the activity, enter the progress from 0 to 100 %, choose the status and add a note or photo of the work done.
                A delayed activity needs a reason; a completed activity must be at 100 %.
              </p>
            </section>
          ) : null}
          <section>
            <h3 className="font-semibold">Common problems</h3>
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              <li>&ldquo;This QR code is not valid&rdquo;: you scanned the wrong code or it was replaced. Ask your supervisor for the current code.</li>
              <li>&ldquo;Already checked in&rdquo;: you already scanned in today. Scan again only when you leave.</li>
              <li>Camera blocked: allow the camera for this site in your browser settings, or type the code by hand.</li>
              <li>No connection: nothing is recorded until the server confirms it. Move to a better signal and try again.</li>
              <li>Forgot your password: use &ldquo;Forgot your password?&rdquo; on the sign-in page, or ask your project manager to reset it.</li>
            </ul>
          </section>
          <p>
            {support ? (
              <a className="font-semibold underline underline-offset-4" href={`mailto:${support}?subject=${encodeURIComponent("Site Manager technical issue")}`}>
                Report a technical issue
              </a>
            ) : (
              <span className="text-ink-soft">To report a technical issue, tell your project manager.</span>
            )}
          </p>
          <p className="text-sm text-ink-soft">The app is in English. This app supports site inspections and judgement; it does not replace them or your emergency procedure.</p>
        </div>
      </Card>

      <p><Link href="/appearance" className="font-semibold underline underline-offset-4">Change the wallpaper</Link></p>

      <form action={signOut}>
        <button className="min-h-12 rounded-md border border-ink bg-paper px-5 font-semibold hover:bg-concrete">Sign out</button>
      </form>
    </div>
  );
}
