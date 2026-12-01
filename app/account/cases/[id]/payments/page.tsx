import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ClientPaymentSummary } from "../../../../../components/ClientPaymentSummary";
import { DirectUploadForm } from "../../../../../components/DirectUploadForm";
import { ReferenceIcon as Icon } from "../../../../../components/ReferenceIcon";
import type { BankInvoiceItem } from "../../../../../lib/bank-invoice-pdf";
import { requireClientCase } from "../../../../../lib/client-case";
import { clientDate, clientText, paymentDaysUntil } from "../../../../../lib/client-language";
import { getClientLanguage } from "../../../../../lib/client-language-server";
import { canPreviewFile } from "../../../../../lib/file-preview";
import { formatKzt, toKztCents } from "../../../../../lib/money";
import { installmentPaidAmounts, paymentSchedule } from "../../../../../lib/payment-summary";

export default async function ClientPayments({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ receiptUploaded?: string; receiptError?: string; contract?: string; invoiceError?: string }> }) {
  const { id } = await params;
  const { supabase, item } = await requireClientCase(id);
  const [query, language, scheduleResult, paymentsResult, contractsResult, receiptsResult, contactResult, allocationsResult, invoiceResult] = await Promise.all([
    searchParams, getClientLanguage(),
    supabase.from("payment_schedule").select("id, contract_id, due_on, amount_kzt, description, cancelled_at, cancellation_reason, updated_at").eq("case_id", id).order("due_on").order("id"),
    supabase.from("payments").select("id, amount_kzt, paid_on, client_note, status").eq("case_id", id).eq("status", "confirmed").order("paid_on", { ascending: false }),
    supabase.from("contracts").select("id, contract_number, signed_on, price_kzt, version_no").eq("case_id", id).order("version_no", { ascending: false }),
    supabase.from("payment_receipts").select("id, original_name, detected_mime_type, status, review_note, created_at").eq("case_id", id).order("created_at", { ascending: false }),
    supabase.from("contact_settings").select("payment_details, bank_invoices_enabled").eq("id", true).maybeSingle(),
    supabase.from("payment_allocations").select("payment_id, schedule_id, amount_kzt").eq("case_id", id),
    supabase.rpc("case_bank_invoice_list", { p_case_id: id }),
  ]);
  if ([scheduleResult, paymentsResult, contractsResult, receiptsResult, contactResult, allocationsResult, invoiceResult].some((result) => result.error)) throw new Error("Не удалось загрузить оплаты");
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const date = (value: string) => clientDate(value, language);
  const rows = scheduleResult.data ?? [];
  const payments = paymentsResult.data ?? [];
  const receipts = receiptsResult.data ?? [];
  const allocations = allocationsResult.data ?? [];
  const paidByInstallment = installmentPaidAmounts(payments, allocations);
  const contracts = contractsResult.data ?? [];
  const contractsById = new Map(contracts.map((contract) => [contract.id, contract]));
  const scheduleById = new Map(rows.map((row) => [row.id, row]));
  const selected = contracts.find((contract) => contract.id === query.contract) ?? contracts[0];
  const visibleRows = rows.filter((row) => !selected || row.contract_id === selected.id || !row.contract_id && selected.id === contracts[0]?.id);
  const activePositions = new Map(visibleRows.filter((row) => !row.cancelled_at).map((row, index) => [row.id, index + 1]));
  const schedule = paymentSchedule(visibleRows, paidByInstallment);
  const paidTotal = payments.reduce((sum, payment) => sum + toKztCents(payment.amount_kzt), BigInt(0));
  const contractBalance = contracts[0] ? toKztCents(contracts[0].price_kzt) - paidTotal : null;
  const active = item.status === "open" && !item.is_suspended;
  const archived = item.status !== "open";
  const uploadsReady = Boolean(process.env.SUPABASE_SECRET_KEY);
  const details = contactResult.data?.payment_details;
  const invoices = (invoiceResult.data ?? []) as BankInvoiceItem[];

  return <section className="client-portal client-portal-payments">
    <header className="client-portal-header"><div><h1>{t("Оплата", "Төлем")}</h1>
      {selected && <p>{selected.signed_on ? t(`Договор от ${date(selected.signed_on)}`, `Шарт: ${date(selected.signed_on)}`) : t(`Договор № ${selected.contract_number}`, `№ ${selected.contract_number} шарт`)} · {formatKzt(toKztCents(selected.price_kzt))}</p>}
    </div></header>
    {contracts.length > 1 && <nav className="client-contract-tabs" aria-label={t("Версии договоров", "Шарт нұсқалары")}>{contracts.map((contract) => <Link key={contract.id} href={`?contract=${contract.id}`} aria-current={contract.id === selected?.id ? "page" : undefined}>{t(`Договор № ${contract.contract_number} · версия ${contract.version_no}`, `№ ${contract.contract_number} шарт · ${contract.version_no}-нұсқа`)}</Link>)}</nav>}
    {archived && <p className="client-surface" role="status">{item.status === "cancelled" ? t("Дело отменено.", "Іс тоқтатылды.") : t("Дело завершено.", "Іс аяқталды.")} {t("Доступна история оплат.", "Төлем тарихы қолжетімді.")}</p>}
    {item.is_suspended && !archived && <p className="client-surface">{t("Дело приостановлено. Оплата через кабинет пока недоступна.", "Іс уақытша тоқтатылды. Кабинет арқылы төлеу әзірге қолжетімсіз.")}</p>}
    {query.receiptUploaded && <p className="case-feedback" role="status">{t("Чек отправлен на проверку.", "Түбіртек тексеруге жіберілді.")}</p>}
    {query.receiptError && <p className="case-feedback is-error" role="alert">{query.receiptError === "duplicate" ? t("Этот файл уже есть в списке чеков.", "Бұл файл түбіртектер тізімінде бар.") : query.receiptError === "storage" ? t("Не удалось сохранить файл. Попробуйте ещё раз.", "Файлды сақтау мүмкін болмады. Қайталап көріңіз.") : t("Не удалось отправить чек. Проверьте файл и статус дела.", "Түбіртекті жіберу мүмкін болмады. Файл мен істің күйін тексеріңіз.")}</p>}
    {query.invoiceError && <p className="case-feedback is-error" role="alert">{query.invoiceError === "changed"
      ? t("Сумма или график изменились. Проверьте текущий остаток и сформируйте счёт заново.", "Сома немесе кесте өзгерді. Қалдықты тексеріп, шотты қайта жасаңыз.")
      : t("Счёт пока недоступен. Уточните реквизиты у сотрудника.", "Шот әзірге қолжетімсіз. Деректемелерді қызметкерден нақтылаңыз.")}</p>}
    {schedule.count > 0 && <ClientPaymentSummary language={language} schedule={archived ? { ...schedule, next: undefined } : schedule}
      details={details} invoiceCaseId={contactResult.data?.bank_invoices_enabled ? id : undefined} suspended={!active} />}
    {invoices.length > 0 && <section className="client-surface">
      <h2>{t("Счета по реквизитам", "Деректемелер бойынша шоттар")}</h2>
      {invoices.map((invoice) => {
        const amount = toKztCents(invoice.amount_kzt);
        const paid = toKztCents(invoice.paid_kzt);
        return <article key={invoice.id} className="client-receipt">
          <strong>{t(`Счёт № ${invoice.invoice_number}`, `№ ${invoice.invoice_number} шот`)} · {formatKzt(amount)}</strong>
          <p>{date(invoice.issued_on)} · {paid >= amount ? t("Оплачен", "Төленді") : !invoice.valid_for_payment
            ? t("Уточните актуальный остаток перед оплатой", "Төлем алдында қалдықты нақтылаңыз")
            : paid > BigInt(0) ? t(`Подтверждено ${formatKzt(paid)}`, `Расталды: ${formatKzt(paid)}`) : t("Ожидает поступления", "Төлем күтіледі")}</p>
          <a className="client-inline-link" href={`/api/bank-invoices/${invoice.id}`}>{t("Скачать PDF", "PDF жүктеу")}</a>
        </article>;
      })}
    </section>}
    <section className="client-surface" id="payment-schedule">
      <h2>{t("График платежей", "Төлем кестесі")}</h2>
      {visibleRows.length ? <ol className="client-installments" role="list">{visibleRows.map((row) => {
        const paid = paidByInstallment.get(row.id) ?? BigInt(0);
        const amount = toKztCents(row.amount_kzt);
        const contract = row.contract_id ? contractsById.get(row.contract_id) : null;
        const current = !archived && row.id === schedule.next?.id;
        const position = activePositions.get(row.id);
        const state = row.cancelled_at ? "cancelled" : paid >= amount ? "paid" : archived ? "archived" : paymentDaysUntil(row.due_on) < 0 ? "overdue" : current ? "current" : "upcoming";
        const status = row.cancelled_at ? t("Остаток отменён", "Қалдық жойылды")
          : state === "paid" ? t("Оплачено", "Төленді")
            : archived ? t("Непогашено в архивном графике", "Архив кестесінде өтелмеген")
              : state === "overdue" ? t("Просрочено", "Мерзімі өтті")
                : paid > BigInt(0) ? t("Частично оплачено", "Ішінара төленді")
                  : current ? t("К оплате", "Төлеу керек") : t("Предстоит", "Алда");
        return <li key={row.id} data-state={state}>
          <details><summary>
            <span className="client-step" aria-hidden="true">{state === "paid" ? <Icon name="Check" size={16} /> : position ?? <Icon name="X" size={16} />}</span>
            <span><time dateTime={row.due_on}>{date(row.due_on)}</time><small>{position ? t(`Платёж ${position}`, `${position}-төлем`) : t("Отменённый платёж", "Күші жойылған төлем")}</small></span>
            <span><strong>{formatKzt(row.cancelled_at || paid >= amount ? paid : amount - paid)}</strong><small>{status}</small></span>
          </summary>
          <div className="client-installment-detail">
            {row.description && <p>{row.description}</p>}
            <p>{contract ? t(`Договор № ${contract.contract_number} · версия ${contract.version_no}`, `№ ${contract.contract_number} шарт · ${contract.version_no}-нұсқа`) : t("Версия договора не указана", "Шарт нұсқасы көрсетілмеген")}</p>
            <p>{t(`Подтверждено ${formatKzt(paid)} из ${formatKzt(amount)}`, `Расталды: ${formatKzt(paid)} / ${formatKzt(amount)}`)}</p>
            {row.cancellation_reason && <p>{row.cancellation_reason}</p>}
          </div></details>
        </li>;
      })}</ol> : <p>{t("График платежей не добавлен.", "Төлем кестесі қосылмаған.")}</p>}
    </section>
    {(selected || receipts.length > 0 || active || payments.length > 0) && <section className="client-surface client-payment-resources">
      {selected && <details><summary><Icon name="FileText" size={18} /><strong>{t("Договор и условия оплаты", "Шарт және төлем талаптары")}</strong></summary>
        <p><a href={`/api/contracts/${selected.id}?preview=1`} target="_blank" rel="noopener noreferrer">{t("Посмотреть договор", "Шартты қарау")}</a> · <a href={`/api/contracts/${selected.id}`}>{t("Скачать PDF", "PDF жүктеп алу")}</a></p>
        {contractBalance !== null && selected.id === contracts[0]?.id && <p>{t("Разница между ценой договора и подтверждёнными оплатами по делу", "Шарт сомасы мен іс бойынша расталған төлемдердің айырмасы")} · {formatKzt(contractBalance)}</p>}
      </details>}
      {(receipts.length > 0 || active) && <details open={query.receiptUploaded || query.receiptError ? true : undefined}><summary><Icon name="ReceiptText" size={18} /><strong>{t("Чеки об оплате", "Төлем түбіртектері")}</strong><span>{receipts.length}</span></summary>
        {receipts.map((receipt) => <article className="client-receipt" key={receipt.id}><strong>{receipt.original_name}</strong><p>{receipt.status === "under_review" ? t("На проверке", "Тексерілуде") : receipt.status === "accepted" ? t("Проверен", "Тексерілді") : t("Отклонён", "Қабылданбады")}{receipt.review_note ? ` · ${receipt.review_note}` : ""}</p><a href={`/api/payment-receipts/${receipt.id}`}>{t("Скачать чек", "Түбіртекті жүктеп алу")}</a>{canPreviewFile(receipt.detected_mime_type) && <> · <a href={`/api/payment-receipts/${receipt.id}?preview=1`} target="_blank" rel="noopener noreferrer">{t("Просмотреть", "Қарау")}</a></>}</article>)}
        {uploadsReady && active && <DirectUploadForm action="/api/payment-receipts" className="staff-form"><input type="hidden" name="caseId" value={id} /><input type="hidden" name="key" value={randomUUID()} /><label>{t("Добавить чек об оплате", "Төлем түбіртегін қосу")}<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,.heif" required /></label><small>{t("Один PDF или изображение до 20 МБ. Оплату подтверждает сотрудник.", "Бір PDF немесе 20 МБ-қа дейінгі сурет. Төлемді қызметкер растайды.")}</small><button type="submit">{t("Отправить чек на проверку", "Түбіртекті тексеруге жіберу")}</button></DirectUploadForm>}
        {active && !uploadsReady && <p>{t("Загрузка чеков пока недоступна.", "Түбіртек жүктеу әзірге қолжетімсіз.")}</p>}
      </details>}
      {payments.length > 0 && <details><summary><Icon name="Check" size={18} /><strong>{t("Подтверждённые оплаты", "Расталған төлемдер")}</strong><span>{formatKzt(paidTotal)}</span></summary>
        {payments.map((payment) => <article className="client-receipt" id={`payment-${payment.id}`} key={payment.id}><strong>{formatKzt(toKztCents(payment.amount_kzt))}</strong><p>{date(payment.paid_on)}{payment.client_note ? ` · ${payment.client_note}` : ""}</p>{allocations.filter((allocation) => allocation.payment_id === payment.id).map((allocation) => {
          const row = scheduleById.get(allocation.schedule_id);
          const contract = row?.contract_id ? contractsById.get(row.contract_id) : null;
          return <p key={allocation.schedule_id}>{formatKzt(toKztCents(allocation.amount_kzt))}{row ? ` · ${date(row.due_on)}` : ""}{contract ? t(` · договор № ${contract.contract_number}, версия ${contract.version_no}`, ` · № ${contract.contract_number} шарт, ${contract.version_no}-нұсқа`) : ""}</p>;
        })}</article>)}
      </details>}
      {active && details?.trim() && <details><summary><Icon name="Landmark" size={18} /><strong>{t("Реквизиты для перевода", "Аударым деректемелері")}</strong></summary><p className="client-payment-details">{details}</p></details>}
    </section>}
  </section>;
}
