import { clientNotificationTitle } from "../../../lib/client-notification";
import { clientDate } from "../../../lib/client-language";
import { AccountHeader } from "../../../components/AccountHeader";
import { getUiText, getClientLanguage } from "../../../lib/client-language-server";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import { notificationActionLabel } from "../../../lib/notification-links";
import { markClientInboxRead, openClientNotification } from "./actions";

export async function generateMetadata(): Promise<Metadata> { const tr = await getUiText(); return { title: tr("Уведомления | Современная защита") }; }

export default async function ClientNotificationsPage({ searchParams }: {
  searchParams: Promise<{ page?: string; read?: string; error?: string }>;
}) {
  const tr = await getUiText();
  const language = await getClientLanguage();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) redirect("/login");
  const query = await searchParams;
  const page = Math.max(1, Math.min(1000, Number.parseInt(query.page ?? "1", 10) || 1));
  const size = 30;
  const [list, unread] = await Promise.all([
    supabase.from("notifications")
      .select("id, kind, title, body, target_path, created_at, read_at", { count: "exact" })
      .eq("recipient_user_id", auth.claims.sub).order("created_at", { ascending: false })
      .range((page - 1) * size, page * size - 1),
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("recipient_user_id", auth.claims.sub).is("read_at", null),
  ]);
  const { data: notifications, count, error } = list;
  if (error || unread.error) throw new Error(tr("Не удалось загрузить уведомления"));
  const pages = Math.ceil((count ?? 0) / size);
  return <main className="account-page"><AccountHeader />
    <div className="account-content account-detail"><Link href="/account" className="account-back">{tr("Мои дела")}</Link><h1>{tr("Уведомления")}</h1><p className="account-email">{tr("Здесь собраны события по всем вашим делам.")}</p>
      {query.read && <p className="case-feedback">{tr("Уведомления отмечены прочитанными.")}</p>}{query.error && <p className="case-feedback is-error">{query.error === "open" ? tr("Не удалось открыть уведомление. Повторите попытку.") : tr("Не удалось обновить уведомления.")}</p>}
      {(unread.count ?? 0) > 0 && <form action={markClientInboxRead} className="case-quiet-form"><button type="submit">{tr("Отметить уведомления прочитанными")}</button></form>}
      {notifications?.length ? <div className="case-card-list">{notifications.map((notice) => <article className="case-work-card" key={notice.id}><div className="case-work-head"><h2>{clientNotificationTitle(language, notice)}</h2><span>{notice.read_at ? tr("Прочитано") : tr("Новое")}</span></div>{notice.body && <p>{notice.body}</p>}<small>{`${clientDate(notice.created_at, language)} · ${clientDate(notice.created_at, language, { hour: "2-digit", minute: "2-digit" })}`}</small><form action={openClientNotification} className="notification-open-form"><input type="hidden" name="notificationId" value={notice.id} /><button type="submit">{tr(notificationActionLabel(notice.target_path, "client"))}</button></form></article>)}</div> : <p className="account-muted">{tr("Уведомлений пока нет.")}</p>}
      {pages > 1 && <nav className="account-pagination" aria-label={tr("Страницы уведомлений")}>{page > 1 && <Link href={`/account/notifications?page=${page - 1}`}>{tr("Назад")}</Link>}<span>{tr("Страница ")}{page} {tr(" из ")}{pages}</span>{page < pages && <Link href={`/account/notifications?page=${page + 1}`}>{tr("Далее")}</Link>}</nav>}
    </div>
  </main>;
}
