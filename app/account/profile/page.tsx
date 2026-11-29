import type { Metadata } from "next";
import { getUiText } from "../../../lib/client-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import { saveOwnProfile } from "./actions";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Профиль | Современная защита") }; }

export default async function ProfilePage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) redirect("/login");
  const [profileResult, clientResult] = await Promise.all([
    supabase.from("profiles").select("email, display_name, phone, city").eq("user_id", auth.claims.sub).maybeSingle(),
    supabase.from("clients").select("full_name, iin").eq("user_id", auth.claims.sub).maybeSingle(),
  ]);
  if (profileResult.error || !profileResult.data || clientResult.error) throw new Error(tr("Не удалось загрузить профиль"));
  const profile = profileResult.data;
  const client = clientResult.data;
  const query = await searchParams;
  return <main className="sovz-panel sovz-page-panel"><h1>{tr("Настройки профиля")}</h1>
      {query.saved && <p className="auth-feedback is-success" role="status">{tr("Профиль сохранён.")}</p>}
      {query.error && <p className="auth-feedback is-error" role="alert">{query.error === "invalid" ? tr("Проверьте телефон и длину полей.") : tr("Не удалось сохранить профиль. Попробуйте ещё раз.")}</p>}
      <div className="sovz-profile-grid"><div><span className="sovz-avatar sovz-avatar-large">{(profile.display_name || client?.full_name || profile.email).slice(0,1).toUpperCase()}</span></div><div><form action={saveOwnProfile} className="auth-form">
        <div className="auth-field"><label htmlFor="profile-email">{tr("Электронная почта")}</label><input id="profile-email" value={profile.email} readOnly autoComplete="email" /></div>
        <div className="auth-field"><label htmlFor="profile-name">{tr("Как к вам обращаться")}</label><input id="profile-name" name="displayName" defaultValue={profile.display_name ?? ""} maxLength={160} autoComplete="name" /></div>
        <div className="auth-field"><label htmlFor="profile-phone">{tr("Телефон")}</label><input id="profile-phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} maxLength={30} autoComplete="tel" placeholder="+7 777 123 45 67" /></div>
        <div className="auth-field"><label htmlFor="profile-city">{tr("Город")}</label><input id="profile-city" name="city" defaultValue={profile.city ?? ""} maxLength={100} autoComplete="address-level2" /></div>
        <button type="submit" className="sovz-button">{tr("Сохранить изменения")}</button>
      </form></div></div>
      <details className="sovz-profile-identity"><summary>{tr("Карточка клиента")}</summary>
        {client ? <><dl className="account-identity-list"><div><dt>{tr("ФИО в карточке")}</dt><dd>{client.full_name}</dd></div>{client.iin && <div><dt>{tr("ИИН")}</dt><dd>•••• •••• {client.iin.slice(-4)}</dd></div>}</dl><p>{tr("Чтобы исправить ФИО или ИИН, ")}<Link href="/account/contacts">{tr("свяжитесь с компанией")}</Link>{tr(". Эти данные меняет сотрудник после проверки личности.")}</p></>
          : <p>{tr("Карточка клиента пока не подключена. После проверки сотрудником здесь появятся ваши данные и дела.")}</p>}
      </details>
      <section className="sovz-profile-identity"><h2>{tr("Управление аккаунтом")}</h2><p>{tr("Вы можете отправить запрос на удаление аккаунта и связанных персональных данных.")}</p><Link href="/delete-account" className="sovz-button sovz-button-outline">{tr("Удалить аккаунт")}</Link></section>
  </main>;
}
