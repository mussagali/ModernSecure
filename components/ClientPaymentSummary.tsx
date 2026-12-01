import Link from "next/link";
import { randomUUID } from "node:crypto";
import { clientDate, clientText, paymentDaysUntil, type ClientLanguage } from "../lib/client-language";
import { formatKzt } from "../lib/money";
import { ClientPaymentSheet } from "./ClientPaymentSheet";

export function ClientPaymentSummary({ language, schedule, details, scheduleHref, suspended, invoiceCaseId }: {
  language: ClientLanguage;
  schedule: { next?: { id?: string; contract_id?: string | null; updated_at?: string; remaining: bigint; due_on: string; position: number }; paid: bigint; total: bigint; count: number; paidCount: number };
  details?: string | null;
  scheduleHref?: string;
  suspended?: boolean;
  invoiceCaseId?: string;
}) {
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const { next, paid, total, count, paidCount } = schedule;
  const ratio = total > BigInt(0) ? Number(paid * BigInt(1000) / total) / 10 : 0;
  const remainingCount = count - paidCount;
  const plural = new Intl.PluralRules("ru").select(remainingCount);
  const days = next ? paymentDaysUntil(next.due_on) : 0;
  const date = next ? clientDate(next.due_on, language, { day: "numeric", month: "long", ...(Math.abs(days) > 180 && { year: "numeric" }) }) : "";
  const due = t(`до ${date}`, `${date} дейін`);
  const parts = next ? t(`Платёж ${next.position} из ${count}`, `${next.position}/${count} төлем`) : "";
  const relative = days === 0 ? t("Сегодня", "Бүгін") : days < 0 ? t("Просрочен", "Мерзімі өтті")
    : t(new Intl.RelativeTimeFormat("ru", { numeric: "auto" }).format(days, "day"), `${days} күннен кейін`);
  return <section className="client-surface client-payment-summary">
    <div className="client-split"><span className="client-subtle">{next ? t("Следующий платёж", "Келесі төлем") + (scheduleHref ? "" : ` · ${next.position}/${count}`) : t("Оплата по графику", "Кесте бойынша төлем")}</span>
      {scheduleHref ? <Link className="client-inline-link" href={scheduleHref}>{t("График платежей", "Төлем кестесі")}</Link> : next && <span className="client-tag" data-state={days < 0 ? "overdue" : "waiting"}>{relative}</span>}
    </div>
    {next && <div className="client-split client-pay-amount"><strong>{formatKzt(next.remaining)}</strong><div><b>{due}</b>{scheduleHref && <small>{relative}</small>}</div></div>}
    {total > BigInt(0) && <div className="client-payment-progress">
      <div className="client-split"><span>{t(`Оплачено ${formatKzt(paid)} из ${formatKzt(total)}`, `Төленді: ${formatKzt(paid)} / ${formatKzt(total)}`)}</span><span>{paidCount} / {count}</span></div>
      <progress max={100} value={ratio} aria-label={t("Оплачено по графику", "Кесте бойынша төленді")} />
      {!scheduleHref && remainingCount > 0 && <span>{t(
        `Осталось ${formatKzt(total - paid)} · ${remainingCount} ${plural === "one" ? "платёж" : plural === "few" ? "платежа" : "платежей"}`,
        `Қалғаны ${formatKzt(total - paid)} · ${remainingCount} төлем`,
      )}</span>}
    </div>}
    {next && !suspended && <ClientPaymentSheet language={language} amount={formatKzt(next.remaining)} subtitle={`${parts} · ${due}`} details={details}
      invoice={invoiceCaseId && next.id && next.contract_id && next.updated_at ? { caseId: invoiceCaseId,
        installmentId: next.id, version: next.updated_at, amountMinor: String(next.remaining), key: randomUUID() } : undefined}
      label={scheduleHref ? t(`Оплатить ${formatKzt(next.remaining)}`, `${formatKzt(next.remaining)} төлеу`) : t("Оплатить", "Төлеу")} />}
  </section>;
}
