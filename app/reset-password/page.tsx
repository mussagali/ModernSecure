import type { Metadata } from "next";
import { getUiText } from "../../lib/client-language-server";
import { redirect } from "next/navigation";
import { AuthForm } from "../../components/AuthForm";
import { AuthFrame } from "../../components/AuthFrame";
import { createClient } from "../../lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Новый пароль | Современная защита") }; }

export default async function ResetPasswordPage() {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?error=reset-link");

  return <AuthFrame title={tr("Новый пароль")} description={tr("Задайте новый пароль для вашего аккаунта.")}><AuthForm mode="reset" /></AuthFrame>;
}
