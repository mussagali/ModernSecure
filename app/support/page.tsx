import type { Metadata } from "next";
import { getUiText } from "../../lib/client-language-server";
import Link from "next/link";
import { AuthFrame } from "../../components/AuthFrame";
import legal from "../../content/legal/documents.ru.json";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Поддержка | Современная защита") }; }
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const tr = await getUiText();

  // Only contacts explicitly approved for public display; never publish private
  // account email or the staff-only contact settings as an implicit fallback.
  const email = process.env.PUBLIC_SUPPORT_EMAIL?.trim() ?? legal.company.email;
  const phone = process.env.PUBLIC_SUPPORT_PHONE?.trim() ?? legal.company.phone;
  const hours = process.env.PUBLIC_SUPPORT_HOURS?.trim();
  const emailLink = /^[^\s@/?#]+@[^\s@/?#]+\.[^\s@/?#]+$/.test(email) ? `mailto:${email}` : null;
  const normalizedPhone = phone.replace(/[\s().-]/g, "");
  const phoneLink = /^\+?\d{6,20}$/.test(normalizedPhone) ? `tel:${normalizedPhone}` : null;

  return <AuthFrame title={tr("Поддержка")} description={tr("Помощь со входом, документами и работой приложения. Для просмотра контактов вход не нужен.")}>
    <section className="auth-support" aria-labelledby="support-contacts">
      <h2 id="support-contacts">{tr("Связаться с компанией")}</h2>
      {emailLink && <p><a href={emailLink}>{email}</a></p>}
      {phoneLink && <p><a href={phoneLink}>{phone}</a></p>}
      {emailLink || phoneLink
        ? <>{hours && <p>{tr("Время работы: ")}{hours}</p>}<p>{tr("При обращении опишите проблему и укажите версию приложения. Не отправляйте пароль, код входа или документы по делу в первое сообщение.")}</p></>
        : <p role="status">{tr("Контакты поддержки пока не опубликованы компанией. Попробуйте открыть страницу позже.")}</p>}
    </section>
    <p><Link href="/forgot-password">{tr("Восстановить пароль")}</Link></p>
    <p><Link href="/delete-account">{tr("Удаление аккаунта и персональных данных")}</Link></p>
    <p>{legal.company.name} {tr(" · БИН ")}{legal.company.bin}</p>
    <p><Link href="/login">{tr("Перейти ко входу")}</Link></p>
  </AuthFrame>;
}
