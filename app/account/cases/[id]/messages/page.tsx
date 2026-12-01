import CaseConversation from "../../../../../components/CaseConversation";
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
  const { id } = await params;
  const { supabase, userId, item } = await requireClientCase(id);
  const query = await searchParams;
  const active = item.status === "open" && !item.is_suspended;
  const [language, history, authorsResult, contactResult, assignments, unreadResult, requests] = await Promise.all([
    getClientLanguage(),
    loadInitialCaseMessages(supabase, id),
    supabase.rpc("case_message_authors", { p_case_id: id }),
    supabase.from("contact_settings").select("phone, business_hours, response_expectation").eq("id", true).maybeSingle(),
    supabase.from("case_assignments").select("staff_members!case_assignments_staff_user_id_fkey(display_name,role)").eq("case_id", id).is("revoked_at", null),
    supabase.rpc("case_unread_message_count", { p_case_id: id }),
    active && process.env.SUPABASE_SECRET_KEY ? supabase.from("document_requests").select("id, title").eq("case_id", id).eq("status", "active").order("due_at", { ascending: true, nullsFirst: false }).order("id") : { data: [], error: null },
  ]);
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const requestIds = requests.data?.map((request) => request.id) ?? [];
  const files = requestIds.length ? await supabase.from("document_files").select("request_id, version_no, status").in("request_id", requestIds).neq("status", "quarantine") : { data: [], error: null };
  const request = !files.error && requests.data?.find((row) => ["missing", "returned", "incomplete"].includes(documentRequestState((files.data ?? []).filter((file) => file.request_id === row.id))));
  const lawyers = (assignments.data ?? []).flatMap((assignment) => {
    const person = assignment.staff_members as unknown as { role: string; display_name: string } | null;
    return person?.role === "lawyer" ? [person.display_name] : [];
  });
  const phone = contactResult.data?.phone?.trim().replace(/[\s().-]/g, "");
  const { messages, olderCursor } = history;
  if (unreadResult.error || authorsResult.error) throw new Error("Не удалось загрузить переписку");
  const senderNames = Object.fromEntries((authorsResult.data ?? []).map((author: { user_id: string; display_name: string }) => [author.user_id, author.display_name]));
  const unread = Number(unreadResult.data ?? 0);
  return <div className="case-conversation-screen">
    <CaseConversation key={id} caseId={id} caseNumber={item.case_number} caseTitle={item.title} backHref={`/account/cases/${id}`} contactName={lawyers[0] || t("Команда юристов", "Заңгерлер тобы")}
      contactSubtitle={lawyers[0] ? t("Юрист по вашему делу", "Сіздің ісіңіз бойынша заңгер") : undefined}
      phone={phone && /^\+?\d{7,15}$/.test(phone) ? phone : undefined} language={language}
      documentAction={request ? { href: `/account/cases/${id}/documents?request=${request.id}#request-${request.id}`, label: request.title === "Справка с места работы" ? t("Отправить справку", "Анықтаманы жіберу") : t("Загрузить документ", "Құжатты жүктеу") } : undefined}
      quickQuestion={/суд|банкрот|сот/i.test(item.title) ? t("Когда заседание?", "Отырыс қашан?") : t("Как продвигается дело?", "Іс қалай жүріп жатыр?")}
      viewer="client" userId={userId} messages={messages} olderCursor={olderCursor} senderNames={senderNames} businessHours={contactResult.data?.business_hours ?? null} responseExpectation={contactResult.data?.response_expectation ?? null} canSend={active} unread={unread} initialNotice={query.sent ? t("Сообщение отправлено", "Хабарлама жіберілді") : undefined} initialError={query.error ? language === "ru" ? errors[query.error] ?? errors.send : "Хабарламаны жіберу мүмкін болмады. Қайталап көріңіз." : undefined}
      readControl={unread > 0 ? <form action={markClientMessagesRead}><input type="hidden" name="caseId" value={id} /><button type="submit">{t("Отметить все прочитанными", "Барлығын оқылды деп белгілеу")}</button></form> : undefined} />
  </div>;
}
