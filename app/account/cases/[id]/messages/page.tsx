import CaseConversation from "../../../../../components/CaseConversation";
import { getUiText } from "../../../../../lib/client-language-server";
import { loadInitialCaseMessages } from "../../../../../lib/case-message-history";
import { requireClientCase } from "../../../../../lib/client-case";
import { clientText } from "../../../../../lib/client-language";
import { getClientLanguage } from "../../../../../lib/client-language-server";
import { documentRequestState } from "../../../../../lib/document-request-state";
import { markClientMessagesRead } from "../actions";

const errors: Record<string, string> = {
  invalid: "Напишите сообщение или прикрепите файл.",
  files: "Можно приложить до 5 PDF или изображений: 20 МБ на файл, 40 МБ вместе.",
  upload: "Не удалось загрузить файл. Повторите отправку.",
  rate: "Слишком много сообщений. Подождите и попробуйте позже.",
  send: "Не удалось отправить сообщение. Повторите попытку.",
};

export default async function ClientMessages({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string; error?: string }> }) {
  const tr = await getUiText();

  const { id } = await params;
  const { supabase, userId, item } = await requireClientCase(id);
  const query = await searchParams;
  const active = item.status === "open" && !item.is_suspended;
  const [language, history, authorsResult, contactResult, assignments, stages, requests] = await Promise.all([
    getClientLanguage(),
    loadInitialCaseMessages(supabase, id),
    supabase.rpc("case_message_authors", { p_case_id: id }),
    supabase.from("contact_settings").select("phone, business_hours, response_expectation").eq("id", true).maybeSingle(),
    supabase.from("case_assignments").select("staff_members!case_assignments_staff_user_id_fkey(display_name,role)").eq("case_id", id).is("revoked_at", null),
    supabase.from("case_stage_events").select("id, to_stage_id, occurred_at").eq("case_id", id).order("occurred_at", { ascending: false }).order("id", { ascending: false }).limit(25),
    active && process.env.SUPABASE_SECRET_KEY ? supabase.from("document_requests").select("id, title").eq("case_id", id).eq("status", "active").order("due_at", { ascending: true, nullsFirst: false }).order("id") : { data: [], error: null },
  ]);
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const stageIds = [...new Set(stages.data?.map((stage) => stage.to_stage_id).filter(Boolean) ?? [])];
  const requestIds = requests.data?.map((request) => request.id) ?? [];
  const [titles, files] = await Promise.all([
    stageIds.length ? supabase.from("stage_templates").select("id, title").in("id", stageIds) : { data: [], error: null },
    requestIds.length ? supabase.from("document_files").select("request_id, version_no, status").in("request_id", requestIds).neq("status", "quarantine") : { data: [], error: null },
  ]);
  const stageNames = new Map((titles.data ?? []).map((stage) => [stage.id, stage.title]));
  const milestones = (stages.data ?? []).flatMap((stage) => {
    const title = stageNames.get(stage.to_stage_id);
    return title ? [{ id: stage.id, title, created_at: stage.occurred_at }] : [];
  });
  const request = !files.error && requests.data?.find((row) => ["missing", "returned", "incomplete"].includes(documentRequestState((files.data ?? []).filter((file) => file.request_id === row.id))));
  const lawyers = (assignments.data ?? []).flatMap((assignment) => {
    const person = assignment.staff_members as unknown as { role: string; display_name: string } | null;
    return person?.role === "lawyer" ? [person.display_name] : [];
  });
  const phone = contactResult.data?.phone?.trim().replace(/[\s().-]/g, "");
  const { messages, olderCursor } = history;
  const { data: reads, error: readsError } = messages.length
    ? await supabase.from("message_reads").select("message_id")
      .eq("reader_user_id", userId).in("message_id", messages.map((message) => message.id))
    : { data: [], error: null };
  if (readsError || authorsResult.error) throw new Error(tr("Не удалось загрузить переписку"));
  const senderNames = Object.fromEntries((authorsResult.data ?? []).map((author: { user_id: string; display_name: string }) => [author.user_id, author.display_name]));
  const readIds = new Set((reads ?? []).map((read) => read.message_id));
  const unread = messages.filter((message) => message.sender_user_id !== userId && !readIds.has(message.id)).length;
  return <div className="case-conversation-screen">
    <CaseConversation key={id} caseId={id} caseNumber={item.case_number} caseTitle={item.title} backHref={`/account/cases/${id}`} contactName={lawyers[0] || t("Команда юристов", "Заңгерлер тобы")}
      contactSubtitle={lawyers[0] ? t("Юрист по вашему делу", "Сіздің ісіңіз бойынша заңгер") : undefined}
      phone={phone && /^\+?\d{7,15}$/.test(phone) ? phone : undefined} language={language} milestones={milestones}
      documentAction={request ? { href: `/account/cases/${id}/documents?request=${request.id}#request-${request.id}`, label: request.title === tr("Справка с места работы") ? t("Отправить справку", "Анықтаманы жіберу") : t("Загрузить документ", "Құжатты жүктеу") } : undefined}
      quickQuestion={/суд|банкрот|сот/i.test(item.title) ? t("Когда заседание?", "Отырыс қашан?") : t("Как продвигается дело?", "Іс қалай жүріп жатыр?")}
      viewer="client" userId={userId} messages={messages} olderCursor={olderCursor} senderNames={senderNames} businessHours={contactResult.data?.business_hours ?? null} responseExpectation={contactResult.data?.response_expectation ?? null} canSend={active} unread={unread} initialNotice={query.sent ? t("Сообщение отправлено", "Хабарлама жіберілді") : undefined} initialError={query.error ? language === "ru" ? errors[query.error] ?? errors.send : "Хабарламаны жіберу мүмкін болмады. Қайталап көріңіз." : undefined}
      readControl={unread > 0 ? <form action={markClientMessagesRead}><input type="hidden" name="caseId" value={id} /><button type="submit">{t("Отметить все прочитанными", "Барлығын оқылды деп белгілеу")}</button></form> : undefined} />
  </div>;
}
