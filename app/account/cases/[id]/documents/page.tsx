import { ListSearch } from "../../../../../components/ListControls";
import { getUiText } from "../../../../../lib/client-language-server";
import { queryText, searchPattern, listHref } from "../../../../../lib/list-query";
import Link from "next/link";
import { NavIcon } from "../../../../../components/NavIcon";
import { formatDeadline } from "../../../../../lib/deadlines";
import { DocumentUploadForm } from "../../../../../components/DocumentUploadForm";
import { requireClientCase } from "../../../../../lib/client-case";
import { clientDate, clientLabel, clientText } from "../../../../../lib/client-language";
import { getClientLanguage } from "../../../../../lib/client-language-server";
import { canPreviewFile } from "../../../../../lib/file-preview";
import { documentRequestLabels, documentRequestState, latestDocumentVersion } from "../../../../../lib/document-request-state";
import { retractDocumentFile } from "./actions";

const fileStatus: Record<string, string> = {
  quarantine: "Загрузка не завершена", under_review: "На проверке", accepted: "Принят",
  returned: "Возвращён", retracted: "Отозван",
};

export default async function ClientDocuments({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uploaded?: string; uploadError?: string; retracted?: string; error?: string; filter?: string; q?: string; request?: string }> }) {
  const tr = await getUiText();

  const { id } = await params;
  const { supabase, item } = await requireClientCase(id);
  const [query, language] = await Promise.all([searchParams, getClientLanguage()]);
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const labels = language === "ru" ? documentRequestLabels : {
    missing: "Жүктеу қажет", under_review: "Заңгер тексеріп жатыр", returned: "Түзету қажет",
    accepted: "Қабылданды", incomplete: "Назар аудару қажет",
  };
  const statuses = language === "ru" ? fileStatus : {
    quarantine: "Жүктеу аяқталмады", under_review: "Тексерілуде", accepted: "Қабылданды",
    returned: "Қайтарылды", retracted: "Кері қайтарылды",
  } as Record<string, string>;
  const q = queryText(query.q);
  let requestQuery = supabase.from("document_requests").select("id, title, instructions, required, due_at, status, closure_reason, created_at").eq("case_id", id);
  if (q) requestQuery = requestQuery.ilike("title", searchPattern(q));
  const { data: requests, error } = await requestQuery.order("created_at", { ascending: false }).order("id");
  if (error) throw new Error(tr("Не удалось загрузить документы"));
  const requestIds = (requests ?? []).map((request) => request.id);
  const { data: files, error: fileError } = requestIds.length ? await supabase.from("document_files").select("id, request_id, version_no, file_position, original_name, detected_mime_type, status, return_reason, uploaded_at").in("request_id", requestIds).neq("status", "quarantine").order("version_no", { ascending: false }).order("file_position") : { data: [], error: null };
  if (fileError) throw new Error(tr("Не удалось загрузить файлы"));
  const filter = query.filter && ["missing", "under_review", "accepted"].includes(query.filter) ? query.filter : "all";
  const visibleRequests = (requests ?? []).filter(request => {
    const state = documentRequestState((files ?? []).filter(file => file.request_id === request.id));
    return filter === "all" || (request.status === "active" && (filter === "missing" ? ["missing", "returned", "incomplete"].includes(state) : state === filter));
  });
  const uploadsReady = Boolean(process.env.SUPABASE_SECRET_KEY);
  return <section className="account-detail-section case-workspace"><h2>{t("Документы", "Құжаттар")}</h2><nav className="client-document-filters" aria-label={t("Фильтр документов", "Құжаттар сүзгісі")}>{[["all", t("Все", "Барлығы")], ["missing", labels.missing], ["under_review", t("На проверке", "Тексерілуде")], ["accepted", t("Приняты", "Қабылданды")]].map(([value, label]) => <Link key={value} href={listHref(`/account/cases/${id}/documents`, { filter: value, q })} aria-current={filter === value ? "page" : undefined}>{label}</Link>)}</nav><ListSearch action={`/account/cases/${id}/documents`} query={q} placeholder={t("Найти документ по названию", "Құжатты атауы бойынша іздеу")} hidden={{ filter }} resetHref={q ? `/account/cases/${id}/documents` : undefined} />
    {query.uploaded && <p className="case-feedback">{t("Файлы получены и переданы сотруднику на рассмотрение.", "Файлдар қабылданып, қызметкерге тексеруге жіберілді.")}</p>}
    {query.retracted && <p className="case-feedback">{t("Файл отозван. Его можно отправить заново.", "Файл кері қайтарылды. Оны қайта жіберуге болады.")}</p>}
    {query.uploadError && <p className="case-feedback is-error">{t("Не удалось отправить файл. Проверьте формат PDF/JPG/PNG/HEIC/HEIF и размер до 20 МБ. Если ошибка сохраняется, обратитесь к сотруднику.", "Файлды жіберу мүмкін болмады. PDF/JPG/PNG/HEIC/HEIF пішімін және көлемі 20 МБ-тан аспайтынын тексеріңіз. Қате қайталанса, қызметкерге хабарласыңыз.")}</p>}
    {query.error && <p className="case-feedback is-error">{t("Не удалось отозвать файл. Возможно, он уже рассмотрен.", "Файлды кері қайтару мүмкін болмады. Ол тексеріліп қойған болуы мүмкін.")}</p>}
    {visibleRequests.length ? <div className="case-card-list">{visibleRequests.map((request) => {
      const requestFiles = (files ?? []).filter((file) => file.request_id === request.id);
      const state = documentRequestState(requestFiles);
      const currentVersion = latestDocumentVersion(requestFiles);
      const canSubmit = uploadsReady && request.status === "active" && item.status === "open"
        && !item.is_suspended && ["missing", "returned", "incomplete"].includes(state);
      return <article className="case-work-card" id={`request-${request.id}`} key={request.id}>
        <details className="client-document-detail" open={query.uploadError || query.request === request.id ? true : undefined}><summary className="case-work-head"><NavIcon name="documents" /><h3>{clientLabel(language, request.title)}</h3><span data-status={state}>{request.status === "active" ? labels[state] : request.status === "not_required" ? t("Не требуется", "Қажет емес") : t("Отменён", "Күші жойылды")}</span><NavIcon name="chevron" size={16} /></summary>
        <p>{request.required ? t("Обязательный документ", "Міндетті құжат") : t("Дополнительный документ", "Қосымша құжат")}{currentVersion ? t(` · текущая версия ${currentVersion}`, ` · ағымдағы нұсқа ${currentVersion}`) : ""}</p>
        {request.closure_reason && <p className="case-feedback">{t("Причина", "Себеп")} · {request.closure_reason}</p>}
        {request.instructions && <p>{request.instructions}</p>}{request.due_at && <small>{t("Срок", "Мерзімі")} · {language === "ru" ? formatDeadline(request.due_at) : `${clientDate(request.due_at, language)} · ${clientDate(request.due_at, language, { hour: "2-digit", minute: "2-digit" })} (Алматы)`}</small>}
        {state === "under_review" && request.status === "active" && <p className="account-muted">{t("Файлы уже получены. Дождитесь решения юриста; если отправили не то, отзовите файлы текущей версии до проверки.", "Файлдар қабылданды. Заңгердің шешімін күтіңіз. Қате файл жіберілсе, оны тексеруге дейін кері қайтарыңыз.")}</p>}
        {state === "returned" && request.status === "active" && <p className="account-muted">{t("Исправьте замечания ниже и отправьте полный набор файлов новой версией.", "Төмендегі ескертулерді түзетіп, файлдардың толық жинағын жаңа нұсқа ретінде жіберіңіз.")}</p>}
        {state === "accepted" && request.status === "active" && <p className="account-muted">{t("Все файлы текущей версии приняты.", "Ағымдағы нұсқаның барлық файлдары қабылданды.")}</p>}
        {requestFiles.map((file) => <div className="case-file-row" id={`file-${file.id}`} key={file.id}><strong>{file.original_name}</strong><span>{t("Версия", "Нұсқа")} {file.version_no} · {statuses[file.status] ?? file.status}</span>{file.return_reason && <p>{t("Комментарий", "Пікір")} · {file.return_reason}</p>}{["under_review", "accepted", "returned"].includes(file.status) && <><a className="case-file-download" href={`/api/document-files/${file.id}`}>{t("Скачать файл", "Файлды жүктеп алу")}</a>{canPreviewFile(file.detected_mime_type) && <> · <a className="case-file-download" href={`/api/document-files/${file.id}?preview=1`} target="_blank" rel="noopener noreferrer">{t("Просмотреть", "Қарау")}</a></>}</>}{file.status === "under_review" && file.version_no === currentVersion && request.status === "active" && item.status === "open" && !item.is_suspended && <form action={retractDocumentFile} className="case-retract-form"><input type="hidden" name="caseId" value={id} /><input type="hidden" name="fileId" value={file.id} /><button type="submit">{t("Отозвать до рассмотрения", "Тексеруге дейін кері қайтару")}</button></form>}</div>)}
        {canSubmit && <DocumentUploadForm caseId={id} requestId={request.id} view="client" language={language} />}
      </details></article>;
    })}</div> : <p className="account-muted">{t("В этом разделе пока нет документов.", "Бұл бөлімде әзірге құжат жоқ.")}</p>}
    {!uploadsReady && <p className="case-safety-note">{t("Загрузка файлов пока не включена.", "Файл жүктеу әзірге қолжетімсіз.")}</p>}
    {uploadsReady && <p className="account-muted">{t("Загрузите документы по запросу сотрудника. После проверки результат появится рядом с файлом.", "Қызметкер сұратқан құжаттарды жүктеңіз. Тексеру нәтижесі файлдың жанында көрінеді.")}</p>}
  </section>;
}
