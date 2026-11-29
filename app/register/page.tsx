import type { Metadata } from "next";
import { getUiText } from "../../lib/client-language-server";
import { redirect } from "next/navigation";
import { AuthForm } from "../../components/AuthForm";
import { AuthFrame } from "../../components/AuthFrame";
import { createClient } from "../../lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Регистрация | Современная защита") }; }

export default async function RegisterPage() {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect("/account");

  return <AuthFrame title={tr("Создать аккаунт")} description={tr("После подтверждения почты главный администратор назначит роль и откроет доступ.")}><AuthForm mode="register" /></AuthFrame>;
}
