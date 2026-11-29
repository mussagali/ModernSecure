import type { Metadata } from "next";
import { getUiText } from "../../lib/client-language-server";
import { AuthForm } from "../../components/AuthForm";
import { AuthFrame } from "../../components/AuthFrame";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Восстановление пароля | Современная защита") }; }

export default async function ForgotPasswordPage() {
  const tr = await getUiText();

  return <AuthFrame title={tr("Забыли пароль?")} description={tr("Укажите почту аккаунта. Если он существует, мы отправим ссылку для смены пароля.")}><AuthForm mode="forgot" /></AuthFrame>;
}
