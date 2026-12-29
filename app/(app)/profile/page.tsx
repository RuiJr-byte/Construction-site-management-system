import type { Metadata } from "next";
import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { roleLabel, roleLabelPt } from "@/lib/nav";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, PageHeader, SectionTitle, inputCls } from "@/components/ui";
import { changePassword, updateProfile } from "@/app/actions-profile";
import { signOut } from "@/app/actions-auth";

export const metadata: Metadata = { title: "Profile and help" };

export default async function ProfilePage() {
  const { profile, project, role } = await getCtx();
  const lang = profile.preferred_language === "pt" ? "pt" : "en";
  const pt = lang === "pt";
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

  return (
    <div className="space-y-5">
      <PageHeader title={pt ? "Perfil e ajuda" : "Profile and help"} />

      <Card>
        <SectionTitle>{pt ? "Os seus dados" : "Your details"}</SectionTitle>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div><dt className="text-sm text-ink-soft">{pt ? "Nome" : "Name"}</dt><dd className="font-semibold">{profile.full_name}</dd></div>
          <div><dt className="text-sm text-ink-soft">{pt ? "Nº de funcionário" : "Employee ID"}</dt><dd className="font-semibold">{profile.employee_id ?? "-"}</dd></div>
          <div><dt className="text-sm text-ink-soft">{pt ? "Função" : "Role"}</dt><dd className="font-semibold">{pt ? roleLabelPt[role] : roleLabel[role]}</dd></div>
          <div><dt className="text-sm text-ink-soft">{pt ? "Projeto" : "Project"}</dt><dd className="font-semibold">{project.name}</dd></div>
          <div><dt className="text-sm text-ink-soft">Email</dt><dd className="font-semibold break-all">{profile.email}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-ink-soft">
          {pt
            ? "O nome, número de funcionário e função são geridos pelo gestor de projeto."
            : "Name, employee ID and role are changed by your project manager."}
        </p>
      </Card>

      <Card>
        <SectionTitle>{pt ? "Contacto, idioma e notificações" : "Contact, language and notifications"}</SectionTitle>
        <ActionForm action={updateProfile}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={pt ? "Telefone" : "Phone number"} htmlFor="phone">
              <input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} className={inputCls} autoComplete="tel" />
            </Field>
            <Field label={pt ? "Idioma da navegação" : "Navigation language"} htmlFor="preferred_language">
              <select id="preferred_language" name="preferred_language" defaultValue={lang} className={inputCls}>
                <option value="en">English (EN)</option>
                <option value="pt">Português (PT)</option>
              </select>
            </Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-1 font-semibold">{pt ? "Receber notificações sobre" : "Send me notifications about"}</legend>
            {[
              ["notify_safety", pt ? "Relatórios de segurança, avarias de equipamento e estados" : "Safety reports, equipment faults and status changes", profile.notify_safety],
              ["notify_activities", pt ? "Tarefas atribuídas, relatórios diários, prazos e atrasos" : "Assigned tasks, daily reports, deadlines and delays", profile.notify_activities],
              ["notify_attendance", pt ? "Correções de presenças" : "Attendance corrections", profile.notify_attendance],
            ].map(([name, text, on]) => (
              <label key={String(name)} className="flex min-h-12 items-center gap-3">
                <input type="checkbox" name={String(name)} defaultChecked={Boolean(on)} className="size-6 accent-ink" />
                <span>{String(text)}</span>
              </label>
            ))}
            <p className="text-sm text-ink-soft">
              {pt ? "Alertas urgentes de segurança não podem ser desativados." : "Urgent safety alerts cannot be switched off."}
            </p>
          </fieldset>
          <SubmitButton>{pt ? "Guardar perfil" : "Save profile"}</SubmitButton>
        </ActionForm>
      </Card>

      <Card>
        <SectionTitle>{pt ? "Alterar palavra-passe" : "Change password"}</SectionTitle>
        <ActionForm action={changePassword} resetOnSuccess>
          <Field label={pt ? "Palavra-passe atual" : "Current password"} htmlFor="current">
            <input id="current" name="current" type="password" className={inputCls} autoComplete="current-password" required />
          </Field>
          <Field label={pt ? "Nova palavra-passe" : "New password"} htmlFor="password" hint={pt ? "Pelo menos 8 caracteres." : "At least 8 characters."}>
            <input id="password" name="password" type="password" minLength={8} className={inputCls} autoComplete="new-password" required />
          </Field>
          <Field label={pt ? "Repetir nova palavra-passe" : "Repeat the new password"} htmlFor="confirm">
            <input id="confirm" name="confirm" type="password" minLength={8} className={inputCls} autoComplete="new-password" required />
          </Field>
          <SubmitButton pending={pt ? "A alterar…" : "Changing…"}>{pt ? "Alterar palavra-passe" : "Change password"}</SubmitButton>
        </ActionForm>
      </Card>

      <Card>
        <SectionTitle>{pt ? "Ajuda" : "Help"}</SectionTitle>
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
            <h3 className="font-semibold">How do I report a hazard or an equipment fault?</h3>
            <p className="text-ink-soft">
              Open <Link href="/safety/new" className="font-semibold underline underline-offset-4">Report a hazard</Link> for unsafe conditions, near misses or incidents,
              or open <Link href="/equipment" className="font-semibold underline underline-offset-4">Equipment</Link> to report a fault on a machine or tool.
              High and critical hazards alert supervisors immediately in real time.
              <strong> Reporting does not make the area safe. Keep clear of the danger and follow site procedures.</strong>
            </p>
          </section>
          {role !== "worker" ? (
            <section>
              <h3 className="font-semibold">How do I update progress, assign tasks or submit daily reports?</h3>
              <p className="text-ink-soft">
                Open an activity to update progress (0–100 %) or assign tasks to workers, and open{" "}
                <Link href="/reports/new" className="font-semibold underline underline-offset-4">Daily reports</Link> at the end of the shift to record weather,
                work completed, workforce and photos. CSV exports and printable PDF summaries are available on Project Overview.
              </p>
            </section>
          ) : null}
          <section>
            <h3 className="font-semibold">What happens when my internet connection drops?</h3>
            <p className="text-ink-soft">
              Hazard reports, progress updates and equipment fault reports submitted while offline are stored temporarily on your device
              and marked clearly as <strong>Saved on this device</strong> (never confirmed early). When signal returns, the sync bar at the top
              uploads them automatically or lets you retry.
            </p>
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
          <p className="text-sm text-ink-soft">This app supports site inspections and judgement; it does not replace them or your emergency procedure.</p>
        </div>
      </Card>

      <p><Link href="/appearance" className="font-semibold underline underline-offset-4">{pt ? "Mudar o fundo" : "Change the wallpaper"}</Link></p>

      <form action={signOut}>
        <button className="min-h-12 rounded-md border border-ink bg-paper px-5 font-semibold hover:bg-concrete">{pt ? "Sair" : "Sign out"}</button>
      </form>
    </div>
  );
}
