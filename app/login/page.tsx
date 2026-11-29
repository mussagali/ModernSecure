import { workspaceDestination } from "../../lib/workspace-destination";
import { getUiText } from "../../lib/client-language-server";
import { getStaffStatus } from "../../lib/staff";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "../../components/AuthForm";
import { AuthFrame } from "../../components/AuthFrame";
import { createClient } from "../../lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Вход | Современная защита") }; }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string; next?: string }> }) {
  const tr = await getUiText();

  const next = (await searchParams).next;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) {
    if (next === "/delete-account") redirect("/delete-account");
    const { staff, error } = await getStaffStatus(supabase);
    if (error) throw new Error(tr("Не удалось проверить роль аккаунта"));
    redirect(workspaceDestination(staff, next));
  }

  const { error, notice } = await searchParams;


  return <AuthFrame title={tr("Вход в аккаунт")} description={tr("Для клиентов и сотрудников компании.")}>{notice === "session-ended" && <p className="auth-feedback" role="status">{tr("Сеанс завершён: этот аккаунт больше недоступен. Можно войти с другим аккаунтом или обратиться к администратору.")}</p>}{notice === "link-sign-in-failed" && <p className="auth-feedback" role="status">{tr("Не удалось автоматически войти по ссылке. Попробуйте войти с паролем. Если email ещё не подтверждён, повторите регистрацию для получения нового письма.")}</p>}{error && <p className="auth-feedback is-error" role="alert">{tr("Ссылка недействительна или срок её действия истёк.")}</p>}<AuthForm mode="login" next={next} /></AuthFrame>;
}
