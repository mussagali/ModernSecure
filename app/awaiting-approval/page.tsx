import type { Metadata } from "next";
import { getUiText } from "../../lib/client-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthFrame } from "../../components/AuthFrame";
import { createClient } from "../../lib/supabase/server";
import { signOutAction } from "../account/actions";
import { AccountAccessRefresh } from "../../components/AccountAccessRefresh";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Ожидание активации | Современная защита") }; }

export default async function AwaitingApprovalPage() {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) redirect("/login");
  const { data: status, error } = await supabase.rpc("account_access_status");
  if (error?.code === "ACCOUNT_REMOVED") redirect("/auth/session-ended");
  if (error) throw new Error(tr("Не удалось проверить активацию аккаунта"));
  if (status === "approved") redirect("/account");
  if (status === "disabled") redirect("/access-denied");
  const { data: contacts, error: contactError } = await supabase.from("contact_settings")
    .select("email, phone, business_hours").eq("id", true).maybeSingle();
  const email = contacts?.email?.trim();
  const phone = contacts?.phone?.replace(/[^\d+]/g, "");
  return <AuthFrame title={tr("Ожидаем активацию")} description={tr("Аккаунт создан. Администратор проверит регистрацию, назначит роль и откроет доступ к кабинету. Статус обновляется автоматически.")}>
    <AccountAccessRefresh />
    <div className="auth-identity"><span>{tr("Ваш аккаунт")}</span><strong>{auth.claims.email as string}</strong></div>
    <Link href="/account" className="primary-action auth-status-action">{tr("Проверить статус")}</Link>
    <section className="auth-support" aria-labelledby="approval-support"><h2 id="approval-support">{tr("Нужна помощь?")}</h2>
      {contactError ? <p>{tr("Не удалось загрузить контакты. Обновите страницу позже.")}</p> : <>
        {email && /^[^\s@/?#]+@[^\s@/?#]+\.[^\s@/?#]+$/.test(email) && <p><a href={`mailto:${email}`}>{email}</a></p>}
        {phone && /^\+?\d{6,20}$/.test(phone) && <p><a href={`tel:${phone}`}>{contacts?.phone}</a></p>}
        {!email && !phone && <p>{tr("Контакты поддержки пока не опубликованы. Свяжитесь с сотрудником компании, который пригласил вас.")}</p>}
        {contacts?.business_hours && <p>{contacts.business_hours}</p>}
      </>}
    </section>
    <form action={signOutAction} className="auth-signout"><button type="submit">{tr("Выйти из аккаунта")}</button></form>
  </AuthFrame>;
}
