import type { Metadata } from "next";
import { getUiText } from "../../lib/client-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthFrame } from "../../components/AuthFrame";
import { SubmitButton } from "../../components/SubmitButton";
import { createClient } from "../../lib/supabase/server";
import { requestAccountDeletion } from "./actions";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Удаление аккаунта | Современная защита") }; }

export default async function DeleteAccountPage({ searchParams }: { searchParams: Promise<{ error?: string; sent?: string }> }) {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const query = await searchParams;
  const result = auth?.claims?.sub ? await supabase.rpc("own_account_deletion_request") : null;
  if (result?.error?.code === "ACCOUNT_REMOVED") redirect("/auth/session-ended");
  const request = result?.data;
  const active = request && request.status !== "completed";
  const statusNames: Record<string, string> = { requested: tr("Зарегистрирован"), in_progress: tr("В обработке"), completed: tr("Обработка завершена") };
  const date = (value: string) => new Date(value).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty" });
  return <AuthFrame wide title={tr("Удаление аккаунта")} description={tr("Отправьте запрос на удаление аккаунта и связанных персональных данных. Отдельное письмо или звонок для отправки запроса не нужны.")}>
    <p>{tr("Запрос обрабатывается вручную в срок до 30 календарных дней; если закон требует более короткого срока, применяется он. После завершения компания направит подтверждение на email аккаунта. Договоры, обязательные учётные документы и материалы, для которых есть законное основание хранения, могут сохраняться; основания и сроки сообщат в ответе.")}</p>
    <p><Link href="/deletion-policy">{tr("Что удаляется и что может сохраняться")}</Link></p>
    {query.error && <p className="auth-feedback is-error" role="alert">{query.error === "confirm" ? tr("Подтвердите намерение удалить аккаунт.") : tr("Не удалось отправить запрос. Повторите позже или обратитесь в поддержку.")}</p>}
    {result?.error ? <p className="auth-feedback is-error" role="alert">{tr("Не удалось проверить статус запроса. Обновите страницу позже или ")}<Link href="/support">{tr("обратитесь в поддержку")}</Link>.</p>
      : request && <section className="auth-support" aria-labelledby="deletion-status"><h2 id="deletion-status">{statusNames[request.status] ?? tr("Статус запроса")}</h2><p>{tr("Номер: ")}{request.id}</p><p>{tr("Получен ")}{date(request.requested_at)}{tr(". Плановый срок: ")}{date(request.due_at)}.</p>{request.response && <p>{request.response}</p>}{active && <p role="status">{tr("Запрос получен. Аккаунт ещё не удалён; повторно отправлять запрос не нужно.")}</p>}</section>}
    {!auth?.claims?.sub ? <><p>{tr("Войдите в аккаунт, который хотите удалить. Запрос доступен клиентам, сотрудникам и аккаунтам, ожидающим активации.")}</p><p><Link href="/login?next=%2Fdelete-account">{tr("Войти для удаления аккаунта")}</Link></p><p><Link href="/forgot-password">{tr("Восстановить доступ")}</Link></p></>
      : !active && !result?.error && <form action={requestAccountDeletion} className="auth-form"><p>{tr("Запрос относится только к вашему текущему аккаунту: ")}{auth.claims.email as string}.</p><label className="consent-check"><input type="checkbox" name="confirm" required /><span>{tr("Прошу удалить мой аккаунт и связанные данные с учётом обязательных оснований хранения.")}</span></label><SubmitButton>{tr("Отправить запрос на удаление")}</SubmitButton></form>}
    <p><Link href="/support">{tr("Поддержка")}</Link> · <Link href="/account">{tr("В кабинет")}</Link></p>
  </AuthFrame>;
}
