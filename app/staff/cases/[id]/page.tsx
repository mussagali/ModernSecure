import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "../../../../components/SubmitButton";
import { requireStaff } from "../../../../lib/staff";
import { assignCase, cancelCase, changeCaseStage, closeCase, resumeCase, revokeCaseAssignment, setCaseUpdateDeadline, suspendCase } from "../../actions";

export const metadata: Metadata = { title: "Карточка дела | Современная защита" };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StageEvent = { id: string; occurred_at: string; to_stage_id: string; client_note: string; change_reason: string | null };

function date(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Almaty" }).format(new Date(value));
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Almaty" }).format(new Date(value));
}

export default async function StaffCaseDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; updated?: string; assigned?: string; revoked?: string; suspended?: string; resumed?: string; closed?: string; cancelled?: string; deadlineSaved?: string; error?: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const { supabase, staff, userId } = await requireStaff();
  const { data: item, error } = await supabase.from("cases").select("id, case_number, title, client_id, service_version_id, current_stage_id, status, is_suspended, next_review_at, result_summary, created_at").eq("id", id).maybeSingle();
  if (error || !item) notFound();
  const [clientResult, stagesResult, eventsResult, suspensionsResult, documentsResult, tasksResult, paymentsResult, assignmentsResult, staffResult, messagesResult, notesResult, deadlineResult] = await Promise.all([
    supabase.from("clients").select("id, full_name, email, user_id").eq("id", item.client_id).maybeSingle(),
    supabase.from("stage_templates").select("id, position, title").eq("version_id", item.service_version_id).order("position"),
    supabase.rpc("staff_case_stage_events", { p_case_id: id }),
    supabase.from("case_suspensions").select("id, reason_for_client, control_at, started_at, ended_at").eq("case_id", id).order("started_at", { ascending: false }).limit(20),
    supabase.from("document_requests").select("id", { count: "exact", head: true }).eq("case_id", id),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("case_id", id),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("case_id", id).eq("status", "confirmed"),
    supabase.from("case_assignments").select("id, staff_user_id").eq("case_id", id).is("revoked_at", null),
    supabase.from("staff_members").select("user_id, display_name, role").eq("active", true).order("display_name"),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("case_id", id),
    supabase.from("case_internal_notes").select("id", { count: "exact", head: true }).eq("case_id", id),
    item.status === "open" ? supabase.rpc("staff_case_update_deadline", { p_case_id: id }) : null,
  ]);
  const stages = stagesResult.data ?? [];
  const currentStage = stages.find((stage) => stage.id === item.current_stage_id);
  const stageName = new Map(stages.map((stage) => [stage.id, stage.title]));
  const query = await searchParams;
  const failed = [clientResult, stagesResult, eventsResult, suspensionsResult, documentsResult, tasksResult, paymentsResult, assignmentsResult, staffResult, messagesResult, notesResult].some((result) => result.error);
  const activeSuspension = suspensionsResult.data?.find((entry) => !entry.ended_at);
  const assignedIds = new Set((assignmentsResult.data ?? []).map((assignment) => assignment.staff_user_id));
  const colleagues = (staffResult.data ?? []).filter((person) => assignedIds.has(person.user_id) && person.user_id !== userId);

  return <><p className="staff-panel-copy">{clientResult.data?.full_name ?? "Клиент"} · открыто {date(item.created_at)}</p>
    {query.created === "1" && <div className="staff-alert is-success" role="status">Дело создано. Номер присвоен автоматически.</div>}
    {query.updated === "1" && <div className="staff-alert is-success" role="status">Этап обновлён. Клиент увидит изменение и пояснение.</div>}
    {query.deadlineSaved === "1" && <div className="staff-alert is-success" role="status">Срок следующего обновления сохранён.</div>}
    {query.assigned === "1" && <div className="staff-alert is-success" role="status">Сотрудник назначен на дело.</div>}
    {query.revoked === "1" && <div className="staff-alert is-success" role="status">Назначение отозвано и записано в журнал.</div>}
    {query.suspended === "1" && <div className="staff-alert is-success" role="status">Дело приостановлено. Клиент видит причину и контрольную дату.</div>}
    {query.resumed === "1" && <div className="staff-alert is-success" role="status">Работа по делу возобновлена.</div>}
    {query.cancelled === "1" && <div className="staff-alert is-success" role="status">Дело отменено. Причина сохранена, незавершённые задачи закрыты.</div>}
    {query.closed === "1" && <div className="staff-alert is-success" role="status">Дело завершено с зафиксированным результатом.</div>}
    {query.error === "outstanding-payments" && <div className="staff-alert is-error" role="alert">Нельзя завершить или отменить дело: в графике есть неоплаченный остаток. Сотрудник с финансовым правом должен подтвердить фактически поступившие деньги или явно отменить остаток срока с указанием причины. Если дело приостановлено, сначала возобновите работу. <Link href={`/staff/cases/${id}/payments`}>Открыть договор и оплаты</Link></div>}
    {query.error && query.error !== "outstanding-payments" && <div className="staff-alert is-error" role="alert">{query.error === "required-documents" ? "Нельзя завершить дело: есть обязательные документы без принятого файла." : query.error === "suspend" ? "Не удалось приостановить дело. Проверьте причину и будущую контрольную дату." : query.error === "resume" ? "Не удалось возобновить дело. Обновите страницу и проверьте статус." : query.error === "cancel" ? "Не удалось отменить дело. Проверьте статус и причину." : query.error === "close" ? "Не удалось завершить дело. Проверьте статус и результат." : query.error === "stage" ? "Не удалось изменить этап. Проверьте актуальность дела; при откате укажите причину." : "Не удалось выполнить действие. Обновите страницу и повторите попытку."}</div>}
    {failed && <div className="staff-alert is-error" role="alert">Часть данных дела не загрузилась. Обновите страницу.</div>}
    {deadlineResult && <section className="staff-panel">
      <h2>Следующее обновление для клиента</h2>
      {deadlineResult.error || !deadlineResult.data ? <p>Не удалось загрузить срок.</p> : <>
        <p>До {dateTime(deadlineResult.data.next_update_due_at)} по времени Алматы.</p>
        {staff.role !== "manager" && <details className="staff-action-disclosure">
          <summary>Изменить срок</summary>
          <form action={setCaseUpdateDeadline} className="staff-form">
            <input type="hidden" name="caseId" value={id} />
            <input type="hidden" name="expectedDueAt" value={deadlineResult.data.next_update_due_at} />
            <label>Дата и время по Алматы <input type="datetime-local" name="dueAt" /></label>
            <small>Пустое поле возвращает общий срок. После публикации обновления он начинает отсчитываться заново.</small>
            <SubmitButton>Сохранить срок</SubmitButton>
          </form>
        </details>}
      </>}
    </section>}
    <div className="staff-summary-grid"><Link href={`/staff/cases/${id}/documents`} className="staff-summary-card"><span>Запросы документов</span><strong>{documentsResult.count ?? 0}</strong><small>Открыть</small></Link><Link href={`/staff/cases/${id}/tasks`} className="staff-summary-card"><span>Задачи</span><strong>{tasksResult.count ?? 0}</strong><small>Открыть</small></Link><Link href={`/staff/cases/${id}/messages`} className="staff-summary-card"><span>Сообщения</span><strong>{messagesResult.count ?? 0}</strong><small>Открыть</small></Link><Link href={`/staff/cases/${id}/payments`} className="staff-summary-card"><span>Платежи</span><strong>{paymentsResult.count ?? 0}</strong><small>Подтверждённые</small></Link><Link href={`/staff/cases/${id}/notes`} className="staff-summary-card"><span>Заметки команды</span><strong>{notesResult.count ?? 0}</strong><small>Только для сотрудников</small></Link></div>
    {!!colleagues.length && <div className="staff-case-colleagues"><span>Работают с вами по делу:</span>{colleagues.map((person) => <Link key={person.user_id} href={`/staff/chat?${new URLSearchParams({ to: person.user_id, fromCase: id })}`}>Написать {person.display_name} в личном чате</Link>)}</div>}
    <div className="staff-detail-grid"><section className="staff-panel"><h2>{currentStage?.title ?? "Не назначен"}</h2><p className="staff-panel-copy">Текущий этап работы. При изменении клиент получит уведомление с вашим пояснением.</p>{staff.role !== "manager" && item.status === "open" && !item.is_suspended && stages.length > 1 && <details className="staff-action-disclosure"><summary>Изменить этап</summary><form action={changeCaseStage} className="staff-form staff-stage-form"><input type="hidden" name="caseId" value={item.id} /><input type="hidden" name="expectedStageId" value={item.current_stage_id ?? ""} /><label>Новый этап <select name="toStageId" required defaultValue=""><option value="" disabled>Выберите этап</option>{stages.filter((stage) => stage.id !== item.current_stage_id).map((stage) => <option value={stage.id} key={stage.id}>{stage.position}. {stage.title}</option>)}</select></label><label>Пояснение для клиента <textarea name="clientNote" required maxLength={2000} rows={3} placeholder="Что изменилось и какой следующий шаг" /></label><label>Причина отката или внутреннее основание <input name="changeReason" maxLength={1000} placeholder="Обязательно при возврате на предыдущий этап" /></label><SubmitButton>Сохранить этап</SubmitButton></form></details>}</section>
      <section className="staff-panel"><h2>{clientResult.data?.full_name ?? "Карточка клиента"}</h2><p className="staff-panel-copy">{clientResult.data?.email ?? "Контактный email не указан"}</p><span className={clientResult.data?.user_id ? "staff-tag is-linked" : "staff-tag"}>{clientResult.data?.user_id ? "Аккаунт привязан" : "Аккаунт не привязан"}</span>{staff.role !== "lawyer" && <Link href="/staff/clients" className="staff-text-link">Открыть клиентов</Link>}<div className="staff-assignment"><h3>Ответственные</h3><p>{(staffResult.data ?? []).filter((person) => assignedIds.has(person.user_id)).map((person) => person.display_name).join(", ") || "Не назначены"}</p>{staff.role === "admin" && (staffResult.data ?? []).some((person) => !assignedIds.has(person.user_id)) && <details className="staff-action-disclosure"><summary>Назначить сотрудника</summary><form action={assignCase} className="staff-form"><input type="hidden" name="caseId" value={id} /><label>Назначить сотрудника<select name="staffUserId" required defaultValue=""><option value="" disabled>Выберите сотрудника</option>{(staffResult.data ?? []).filter((person) => !assignedIds.has(person.user_id)).map((person) => <option value={person.user_id} key={person.user_id}>{person.display_name} · {person.role}</option>)}</select></label><SubmitButton>Назначить</SubmitButton></form></details>}</div></section></div>
    {staff.role === "admin" && !!assignmentsResult.data?.length && <details className="staff-action-disclosure"><summary>Управление назначениями</summary><div className="staff-work-list">{assignmentsResult.data.map((assignment) => { const person = staffResult.data?.find((entry) => entry.user_id === assignment.staff_user_id); return <article className="staff-work-card" key={assignment.id}><h3>{person?.display_name ?? "Сотрудник"}</h3><form action={revokeCaseAssignment} className="staff-form staff-access-form"><input type="hidden" name="caseId" value={id} /><input type="hidden" name="assignmentId" value={assignment.id} /><label>Причина отзыва<input name="reason" required maxLength={500} placeholder="Например, дело передано другому юристу" /></label><SubmitButton>Отозвать назначение</SubmitButton></form></article>; })}</div></details>}
    <section className="staff-list-section"><div className="staff-section-heading"><h2>Статус дела</h2></div>{(item.status === "closed" || item.status === "cancelled") ? <div className="staff-panel"><p>{item.status === "cancelled" ? "Дело отменено. Причина:" : "Дело завершено. Зафиксированный результат:"}</p><p>{item.result_summary}</p></div> : item.is_suspended ? <div className="staff-panel"><p>Причина для клиента: {activeSuspension?.reason_for_client ?? "Не указана"}</p>{item.next_review_at && <p>Контрольная дата: {dateTime(item.next_review_at)} (Алматы)</p>}{staff.role !== "manager" && <form action={resumeCase} className="staff-form"><input type="hidden" name="caseId" value={id} /><SubmitButton>Возобновить работу</SubmitButton></form>}</div> : item.status === "open" && staff.role !== "manager" ? <div className="staff-detail-grid"><details className="form-disclosure"><summary>Приостановить дело</summary><div className="disclosure-body"><p>Клиент увидит причину и дату следующей проверки. Действия по делу будут временно ограничены.</p><form action={suspendCase} className="staff-form"><input type="hidden" name="caseId" value={id} /><label>Причина для клиента<textarea name="reason" required maxLength={2000} rows={3} /></label><label>Контрольная дата и время (Алматы, UTC+5)<input name="controlAt" type="datetime-local" required /></label><SubmitButton>Приостановить дело</SubmitButton></form></div></details><details className="form-disclosure"><summary>Завершить дело</summary><div className="disclosure-body"><p>Укажите фактический результат. Все обязательные запросы документов должны иметь принятый файл. Неоплаченные остатки графика нужно урегулировать до завершения дела.</p><form action={closeCase} className="staff-form"><input type="hidden" name="caseId" value={id} /><label>Результат для клиента<textarea name="result" required maxLength={4000} rows={4} /></label><SubmitButton>Завершить дело</SubmitButton></form></div></details></div> : <p className="staff-panel-copy">{item.status === "open" ? "Дело в работе. Изменять статус может юрист или администратор." : "Дело не находится в активной работе."}</p>}{!!suspensionsResult.data?.length && <ol className="staff-event-list">{suspensionsResult.data.map((entry) => <li key={entry.id}><time dateTime={entry.started_at}>{dateTime(entry.started_at)}</time><strong>{entry.ended_at ? "Приостановка завершена" : "Приостановлено"}</strong><p>{entry.reason_for_client}</p>{entry.control_at && <small>Контроль: {dateTime(entry.control_at)} (Алматы)</small>}</li>)}</ol>}</section>

    {staff.role !== "manager" && item.status === "open" && <details className="form-disclosure"><summary>Отменить дело</summary><div className="disclosure-body"><p>Укажите причину прекращения работы. Незавершённые запросы и задачи будут отменены. История и финансовые записи сохранятся; клиент увидит причину. Неоплаченные остатки графика нужно урегулировать до отмены. Возобновление отменённого дела не предусмотрено.</p><form action={cancelCase} className="staff-form"><input type="hidden" name="caseId" value={id} /><label>Причина для клиента<textarea name="reason" required maxLength={2000} rows={3} /></label><SubmitButton>Подтвердить отмену дела</SubmitButton></form></div></details>}
    {staff.role === "admin" && <p className="staff-case-audit-link"><Link href={`/staff/audit?case=${id}`}>Посмотреть все действия по этому делу в журнале</Link></p>}
    <section className="staff-list-section"><div className="staff-section-heading"><h2>История этапов</h2><span>{eventsResult.data?.length ?? 0} изменений</span></div>{eventsResult.data?.length ? <ol className="staff-event-list">{eventsResult.data.map((event: StageEvent) => <li key={event.id}><time dateTime={event.occurred_at}>{date(event.occurred_at)}</time><strong>{stageName.get(event.to_stage_id) ?? "Этап"}</strong><p>{event.client_note}</p>{event.change_reason && <small>Основание: {event.change_reason}</small>}</li>)}</ol> : <div className="staff-empty-box"><h3>Изменений пока нет</h3><p>Здесь появится история после смены этапа.</p></div>}</section>
  </>;
}
