import Link from "next/link";
import { ClientPaymentSummary } from "../../../../components/ClientPaymentSummary";
import { NavIcon } from "../../../../components/NavIcon";
import { ReferenceIcon as Icon } from "../../../../components/ReferenceIcon";
import { caseChatEventLabel, type CaseChatEventKind } from "../../../../lib/case-chat-event";
import { requireClientCase } from "../../../../lib/client-case";
import { clientDate, clientLabel, clientStageLabel, clientText } from "../../../../lib/client-language";
import { getClientLanguage } from "../../../../lib/client-language-server";
import { clientNextActions } from "../../../../lib/client-next-actions";
import { documentRequestState, latestDocumentVersion } from "../../../../lib/document-request-state";
import { installmentPaidAmounts, paymentSchedule } from "../../../../lib/payment-summary";
import { markClientNotificationsRead } from "./actions";
import { openClientNotification } from "../../notifications/actions";

export default async function ClientCaseOverview({ params, home = false }: { params: Promise<{ id: string }>; home?: boolean }) {
  const { id } = await params;
  const { supabase, userId, item } = await requireClientCase(id);
  const root = `/account/cases/${id}`;
  const active = item.status === "open" && !item.is_suspended;
  const [language, stagesResult, eventsResult, suspensionsResult, tasksResult, docsResult, unreadResult, assignmentsResult, contractsResult, noticesResult, versionResult, financial, latest] = await Promise.all([
    getClientLanguage(),
    supabase.from("stage_templates").select("id, position, title, client_description").eq("version_id", item.service_version_id).order("position"),
    home ? Promise.resolve({ data: [], error: null }) : supabase.from("case_stage_events").select("from_stage_id, to_stage_id, occurred_at").eq("case_id", id).order("occurred_at", { ascending: false }).order("id", { ascending: false }).limit(100),
    item.is_suspended ? supabase.from("case_suspensions").select("reason_for_client").eq("case_id", id).is("ended_at", null).order("started_at", { ascending: false }).limit(1) : Promise.resolve({ data: [], error: null }),
    supabase.from("tasks").select("id, title, kind, document_request_id, status, due_at").eq("case_id", id).eq("status", "new").order("due_at", { ascending: true, nullsFirst: false }).limit(100),
    supabase.from("document_requests").select("id, title, status, due_at").eq("case_id", id).eq("status", "active").order("created_at", { ascending: false }).order("id"),
    supabase.rpc("case_unread_message_count", { p_case_id: id }),
    supabase.from("case_assignments").select("staff_user_id").eq("case_id", id).is("revoked_at", null),
    supabase.from("contracts").select("id, signed_on").eq("case_id", id).order("version_no", { ascending: false }).limit(1),
    home ? Promise.resolve({ data: [], error: null }) : supabase.from("notifications").select("id, title, created_at").eq("case_id", id).eq("recipient_user_id", userId).is("read_at", null).order("created_at", { ascending: false }).limit(5),
    supabase.from("service_template_versions").select("service_id").eq("id", item.service_version_id).maybeSingle(),
    home && item.status === "open" ? Promise.all([
      supabase.from("payment_schedule").select("id, contract_id, due_on, amount_kzt, cancelled_at, updated_at").eq("case_id", id).order("due_on").order("id"),
      supabase.from("payments").select("id, status").eq("case_id", id).eq("status", "confirmed"),
      supabase.from("payment_allocations").select("payment_id, schedule_id, amount_kzt").eq("case_id", id),
      supabase.from("contact_settings").select("payment_details, bank_invoices_enabled").eq("id", true).maybeSingle(),
    ]) : null,
    home ? supabase.from("messages").select("body, created_at, sender_user_id, event_kind").eq("case_id", id).neq("sender_user_id", userId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1) : null,
  ]);
  if ([stagesResult, eventsResult, suspensionsResult, tasksResult, docsResult, unreadResult, assignmentsResult, contractsResult, noticesResult, versionResult, ...(financial ?? []), latest].some((result) => result?.error) || !versionResult.data) {
    throw new Error("Не удалось загрузить данные дела");
  }
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const label = (value: string) => clientLabel(language, value);
  const date = (value: string) => clientDate(value, language);
  const stages = stagesResult.data ?? [];
  const events = eventsResult.data ?? [];
  const currentIndex = stages.findIndex((stage) => stage.id === item.current_stage_id);
  const currentStage = stages[currentIndex];
  const status = item.status === "closed" ? t("Дело завершено", "Іс аяқталды")
    : item.status === "cancelled" ? t("Дело отменено", "Іс тоқтатылды")
      : item.is_suspended ? t("Дело приостановлено", "Іс уақытша тоқтатылды") : null;
  const requests = docsResult.data ?? [];
  const staffIds = (assignmentsResult.data ?? []).map((assignment) => assignment.staff_user_id);
  const message = latest?.data?.[0];
  const [filesResult, staffResult, authorsResult, service] = await Promise.all([
    requests.length ? supabase.from("document_files").select("id, request_id, version_no, status").in("request_id", requests.map((request) => request.id)).neq("status", "quarantine") : { data: [], error: null },
    staffIds.length ? supabase.from("staff_members").select("user_id, display_name, role").in("user_id", staffIds) : { data: [], error: null },
    message && !message.event_kind ? supabase.rpc("case_message_authors", { p_case_id: id }) : { data: [], error: null },
    supabase.from("service_templates").select("name").eq("id", versionResult.data.service_id).maybeSingle(),
  ]);
  if (filesResult.error || staffResult.error || authorsResult.error || service.error) throw new Error("Не удалось загрузить документы и участников дела");
  const lawyers = (staffResult.data ?? []).filter((person) => person.role === "lawyer");
  const unread = Number(unreadResult.data ?? 0);
  const actions = clientNextActions({ caseId: id, caseActive: active, tasks: tasksResult.data ?? [], requests, files: filesResult.data ?? [], unreadMessages: unread });
  const action = actions.find((entry) => entry.kind !== "message");
  const linkedDocument = (href: string) => href.replace(/\/documents#request-([^#]+)$/, "/documents?request=$1#request-$1");
  const serviceName = label(service.data?.name ?? item.title);
  const payment = financial ? paymentSchedule(financial[0].data ?? [], installmentPaidAmounts(financial[1].data ?? [], financial[2].data ?? [])) : null;
  const contract = contractsResult.data?.[0];
  const scheduleQuery = payment?.next?.contract_id && payment.next.contract_id !== contract?.id ? `?contract=${payment.next.contract_id}` : "";

  if (home) {
    const author = (authorsResult.data ?? []).find((person: { user_id: string; display_name: string }) => person.user_id === message?.sender_user_id)?.display_name;
    const preview = message?.event_kind ? caseChatEventLabel(message.event_kind as CaseChatEventKind, language)
      : message?.body === "Вложение" ? t("Вложение", "Тіркеме") : message?.body;
    return <div className="client-portal-stack">
      {action && <Link className="client-needed" href={linkedDocument(action.href)}>
        <span className="client-round"><Icon name={action.kind === "document" ? "Upload" : "ListChecks"} /></span>
        <span><small>{t("Нужно от вас", "Сізден қажет")}</small><strong>{action.kind === "document" && action.title === "Справка с места работы" && action.detail === "Загрузить документ" ? t("Загрузите справку с места работы", "Жұмыс орнынан анықтаманы жүктеңіз") : label(action.title)}</strong></span><NavIcon name="chevron" size={18} />
      </Link>}
      <section className="client-surface client-case-preview">
        <div className="client-split"><span className="client-subtle">{serviceName}</span>{currentIndex >= 0 && <span className="client-tag">{t(`Этап ${currentIndex + 1} из ${stages.length}`, `Кезең ${currentIndex + 1}/${stages.length}`)}</span>}</div>
        <h2>{status || (currentStage && clientStageLabel(language, currentStage.title)) || t("Этап ещё не назначен", "Кезең әлі тағайындалған жоқ")}</h2>
        {item.is_suspended ? suspensionsResult.data?.[0]?.reason_for_client && <p>{suspensionsResult.data[0].reason_for_client}</p> : currentStage?.client_description && <p>{label(currentStage.client_description)}</p>}
        {stages.length > 0 && currentIndex >= 0 && <div className="client-stage-progress" aria-hidden="true">{stages.map((stage, index) => <span key={stage.id} data-state={index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming"} />)}</div>}
        <Link className="client-card-link" href={root}>{t("Все этапы и документы", "Барлық кезеңдер мен құжаттар")}<NavIcon name="chevron" size={18} /></Link>
      </section>
      {payment && payment.count > 0 && <ClientPaymentSummary language={language} schedule={payment} details={financial?.[3].data?.payment_details}
        invoiceCaseId={financial?.[3].data?.bank_invoices_enabled ? id : undefined} scheduleHref={`${root}/payments${scheduleQuery}#payment-schedule`} suspended={!active} />}
      {message && <Link className="client-surface client-message-preview" href={`${root}/messages`}>
        <span className="client-round">{author?.trim().slice(0, 1).toLocaleUpperCase(language) || <Icon name="MessageCircle" />}</span>
        <span><strong>{author || t("Чат по делу", "Іс бойынша чат")}</strong><small>{preview}</small></span>
        <span><small>{clientDate(message.created_at, language, { hour: "2-digit", minute: "2-digit" })}</small>{unread > 0 && <b className="client-unread" aria-label={t(`Непрочитанных: ${unread}`, `Оқылмағаны: ${unread}`)}>{unread > 99 ? "99+" : unread}</b>}</span>
      </Link>}
    </div>;
  }

  const enteredAt = new Map<string, string>();
  const completed = new Set<string>();
  for (const event of events) {
    if (event.to_stage_id && !enteredAt.has(event.to_stage_id)) enteredAt.set(event.to_stage_id, event.occurred_at);
    if (event.from_stage_id) completed.add(event.from_stage_id);
  }
  const shownDocuments = requests.map((request) => {
    const files = (filesResult.data ?? []).filter((file) => file.request_id === request.id);
    const currentFiles = files.filter((file) => file.version_no === latestDocumentVersion(files));
    return { request, state: documentRequestState(files), file: currentFiles.length === 1 ? currentFiles[0] : null };
  });
  const orderedDocuments = [...shownDocuments].sort((a, b) => Number(b.state !== "accepted") - Number(a.state !== "accepted"));
  const statusLabels = {
    accepted: t("Проверено юристом", "Заңгер тексерді"), missing: t("Нужно загрузить", "Жүктеу қажет"),
    returned: t("Нужно исправить", "Түзету қажет"), incomplete: t("Нужен полный комплект", "Толық жинақ қажет"),
    under_review: t("На проверке", "Тексерілуде"),
  };
  return <div className="client-portal client-portal-case">
    <header className="client-portal-header"><div><h1>{t("Моё дело", "Менің ісім")}</h1><p>№ {item.case_number} · {label(item.title)}</p>{item.title !== service.data?.name && <p>{serviceName}</p>}</div></header>
    <section className="client-surface client-lawyer">
      <span className="client-round">{lawyers[0]?.display_name.trim().slice(0, 1).toLocaleUpperCase(language) || <Icon name="User" />}</span>
      <div><small>{t("Ваш юрист", "Сіздің заңгеріңіз")}</small><strong>{lawyers.map((lawyer) => lawyer.display_name).join(", ") || t("Юрист пока не назначен", "Заңгер әлі тағайындалған жоқ")}</strong></div>
      <Link className="client-round" href={`${root}/messages`} aria-label={t("Открыть чат", "Чатты ашу")}><Icon name="MessageCircle" /></Link>
      <Link className="client-round" href="/account/contacts" aria-label={t("Контакты компании", "Компанияның байланыс деректері")}><Icon name="Contact" /></Link>
    </section>
    <section className="client-surface" id="case-history">
      <h2>{t("Ход дела", "Істің барысы")}</h2>
      {status && <p><strong>{status}</strong>{suspensionsResult.data?.[0]?.reason_for_client && <> · {suspensionsResult.data[0].reason_for_client}</>}</p>}
      {item.next_review_at && <p>{t("Следующая проверка", "Келесі тексеру")} · {date(item.next_review_at)}</p>}
      {item.status !== "open" && item.result_summary && <p>{item.result_summary}</p>}
      {stages.length ? <ol className="client-stage-timeline" role="list">{stages.map((stage, index) => {
        const current = index === currentIndex;
        const done = (currentIndex < 0 || index < currentIndex) && completed.has(stage.id);
        const started = enteredAt.get(stage.id);
        return <li key={stage.id} data-state={current ? "current" : done ? "done" : "upcoming"} aria-current={current ? "step" : undefined}>
          <span className="client-step" aria-hidden="true">{done ? <Icon name="Check" size={15} /> : index + 1}</span>
          <div><strong>{clientStageLabel(language, stage.title)}</strong>
            {current && <span className="client-tag">{t("Сейчас", "Қазір")}</span>}
            {started && done && <time dateTime={started}>{date(started)}</time>}
            {stage.client_description && !done && <p>{label(stage.client_description)}</p>}
          </div>
        </li>;
      })}</ol> : <p>{t("Этапы дела ещё формируются.", "Іс кезеңдері әлі дайындалып жатыр.")}</p>}
      {events.length > 0 && <Link className="client-inline-link" href={`${root}/history`}>{t("Вся история этапов", "Кезеңдердің толық тарихы")}</Link>}
    </section>
    <section className="client-surface" id="case-documents">
      <div className="client-split"><h2>{t("Документы", "Құжаттар")}</h2><span className="client-subtle">{shownDocuments.filter((entry) => entry.state === "accepted").length + Number(Boolean(contract))} / {shownDocuments.length + Number(Boolean(contract))}</span></div>
      {orderedDocuments.length > 0 && <ul className="client-document-list">{orderedDocuments.slice(0, 8).map(({ request, state, file }) => {
        const needsUpload = active && Boolean(process.env.SUPABASE_SECRET_KEY) && ["missing", "returned", "incomplete"].includes(state);
        const href = `${root}/documents?request=${request.id}#request-${request.id}`;
        return <li key={request.id} data-state={state}><Link href={href}><span className="client-round"><Icon name={state === "accepted" ? "Check" : "FileText"} size={18} /></span><span><strong>{label(request.title)}</strong><small>{statusLabels[state]}</small></span></Link>
          {needsUpload ? <Link className="client-dark-button" href={href}>{t("Загрузить", "Жүктеу")}</Link> : state === "accepted" && file && <a className="client-icon-button" href={`/api/document-files/${file.id}`} aria-label={t("Скачать файл", "Файлды жүктеп алу")}><NavIcon name="down" size={18} /></a>}
        </li>;
      })}</ul>}
      {contract && <div className="client-document-list client-contract-row"><a href={`/api/contracts/${contract.id}`}><span className="client-round"><Icon name="FileText" size={18} /></span><span><strong>{t("Договор на оказание услуг", "Қызмет көрсету шарты")}</strong><small>PDF{contract.signed_on ? ` · ${date(contract.signed_on)}` : ""}</small></span><NavIcon name="down" size={18} /></a></div>}
      <Link className="client-inline-link" href={`${root}/documents`}>{t("Все документы", "Барлық құжаттар")}</Link>
    </section>
    {actions.some((entry) => entry.kind === "task") && <section className="client-surface"><h2>{t("Задачи", "Тапсырмалар")}</h2><ul className="case-simple-list">{actions.filter((entry) => entry.kind === "task").slice(0, 5).map((entry) => <li key={entry.href}><Link href={entry.href}>{label(entry.title)}</Link>{entry.dueAt && <small>{date(entry.dueAt)}</small>}</li>)}</ul></section>}
    {!!noticesResult.data?.length && <section className="client-surface"><h2>{t("Новые события", "Жаңа оқиғалар")}</h2><ul className="case-simple-list">{noticesResult.data.map((notice) => <li key={notice.id}><form action={openClientNotification} className="notification-open-form"><input type="hidden" name="notificationId" value={notice.id} /><button type="submit">{notice.title}</button></form><small>{date(notice.created_at)}</small></li>)}</ul><form action={markClientNotificationsRead} className="case-quiet-form"><input type="hidden" name="caseId" value={id} /><button type="submit">{t("Отметить события прочитанными", "Оқиғаларды оқылды деп белгілеу")}</button></form></section>}
    <div className="client-portal-links"><Link href={`${root}/tasks`}>{t("Все задачи", "Барлық тапсырмалар")}</Link><Link href={`${root}/payments`}>{item.status === "open" ? t("Договор и оплаты", "Шарт және төлемдер") : t("Открыть договор и историю оплат", "Шарт пен төлем тарихын ашу")}</Link><Link href="/account/select-case">{t("Все мои дела", "Барлық істерім")}</Link></div>
  </div>;
}
