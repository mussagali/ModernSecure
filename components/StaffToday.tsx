import Link from "next/link";
import { formatKzt, toKztCents } from "../lib/money";
import { countLabel } from "../lib/staff-worklist";
import { ReferenceIcon as Icon, type ReferenceIconName } from "./ReferenceIcon";

export type StaffTodayPayment = { overdue_amount: string | number; overdue_clients: number; week_amount: string | number; week_installments: number };

export function StaffToday({ pending, unread, overdue, unassigned, stale, review, payments, admin }: {
  pending?: number | null; unread: number | null; overdue: number | null; unassigned?: number | null;
  stale: number | null; review: number | null; payments?: StaffTodayPayment; admin: boolean;
}) {
  const date = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Almaty" }).format(new Date());
  const queues: { label: string; subtitle: string; href: string; icon: ReferenceIconName; count: number | null; tone?: "urgent" | "waiting" }[] = [
    ...(admin ? [{ label: "Заявки на доступ", subtitle: "Назначить роль новым аккаунтам", href: "/staff/team?tab=pending", icon: "UserPlus" as const, count: pending ?? null }] : []),
    { label: "Новые сообщения", subtitle: "Диалоги с клиентами", href: "/staff/inbox?unread=1", icon: "MessageCircle", count: unread },
    { label: "Просроченные задачи", subtitle: "Срок прошёл", href: "/staff/cases?attention=overdue", icon: "ListChecks", count: overdue, tone: "urgent" },
    ...(admin ? [{ label: "Дела без ответственного", subtitle: "Назначить юриста", href: unassigned ? "/staff/overview#staff-unassigned" : "/staff/cases", icon: "BriefcaseBusiness" as const, count: unassigned ?? null, tone: "waiting" as const }] : []),
    { label: "Клиент ждёт новостей", subtitle: "Нет обновлений по делу", href: "/staff/cases/stale", icon: "Bell", count: stale, tone: "waiting" },
  ];
  return <div className="staff-today">
    <header><p>{date}</p><h1>Сегодня</h1></header>
    <section><h2>Требует внимания</h2>
      <ul>{queues.map((item) => <li key={item.href}>
        <Link href={item.href} data-tone={item.count ? item.tone : undefined}><span className="staff-today-icon"><Icon name={item.icon} size={18} /></span>
          <span><strong>{item.label}</strong><small>{item.count === null ? "Не удалось загрузить" : item.subtitle}</small></span><b>{item.count ?? "—"}</b>
        </Link>
      </li>)}</ul>
      <Link href={admin ? "/staff/review" : "/staff/cases?attention=documents"} className="staff-today-review" data-clear={review === 0}><Icon name={review === 0 ? "Check" : "FileText"} size={16} />{review === null ? "Не удалось загрузить очередь проверки" : review === 0 ? "Документы и ответы на проверке — всё разобрано" : "Документы и ответы на проверке"}</Link>
    </section>
    {admin && <section><div className="staff-today-heading"><h2>Платежи клиентов</h2><Link href="/staff/payments">Все</Link></div>
      {payments ? <div className="staff-today-payment-grid">
        <Link href="/staff/payments?period=overdue" data-tone="urgent"><small>Просрочено</small><strong>{formatKzt(toKztCents(payments.overdue_amount))}</strong><small>{countLabel(Number(payments.overdue_clients), "клиент", "клиента", "клиентов")}</small></Link>
        <Link href="/staff/payments?period=week"><small>На этой неделе</small><strong>{formatKzt(toKztCents(payments.week_amount))}</strong><small>{countLabel(Number(payments.week_installments), "платёж", "платежа", "платежей")}</small></Link>
      </div> : <p>Не удалось загрузить сводку платежей.</p>}
    </section>}
  </div>;
}
