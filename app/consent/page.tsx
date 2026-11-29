import { AuthFrame } from "../../components/AuthFrame";
import { getUiText } from "../../lib/client-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { SubmitButton } from "../../components/SubmitButton";
import { signOutAction } from "../account/actions";
import { acceptConsents } from "./actions";
import { requireAccountApproval } from "../../lib/account-access";

export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ error?: string; view?: string }> }) {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) redirect("/login");
  await requireAccountApproval(supabase);
  const { data: accepted, error: statusError } = await supabase.rpc("client_consent_status");
  if (statusError) throw new Error(tr("Не удалось проверить согласия"));
  const query = await searchParams;
  const readOnly = query.view === "1";
  if (accepted === true && !readOnly) redirect("/account");
  const { data: documents, error } = await supabase.from("legal_documents").select("id, title, body, version, document_type").eq("is_current", true).order("document_type");
  if (error) throw new Error(tr("Не удалось загрузить условия"));
  return <AuthFrame wide title={readOnly ? tr("Правовые документы") : tr("Перед началом работы")} description={readOnly ? tr("Действующие документы компании.") : tr("Прочитайте документы и отметьте своё согласие. Рекламные сообщения — по вашему желанию.")}>
    <Link href="/account" className="account-back">{tr("В кабинет")}</Link>
    {query.error && <p className="case-feedback is-error" role="alert">{tr("Не удалось сохранить согласие. Обновите страницу и попробуйте снова. Если ошибка повторится, обратитесь в поддержку.")}</p>}
    {documents?.length ? <form action={acceptConsents} className="consent-form">{documents.map((doc) => <section key={doc.id} className="case-work-card">
      <details open={readOnly}><summary>{doc.title} {tr(" · версия ")}{doc.version}</summary><div className="legal-body">{doc.body}</div></details>
      {!readOnly && <label className="consent-check"><input type="checkbox" name="documentId" value={doc.id} required={doc.document_type !== "marketing"} /><span>{doc.document_type === "marketing" ? tr("Хочу получать рекламные сообщения (необязательно)") : `${tr("Принимаю документ")} «${doc.title}»`}</span></label>}
    </section>)}{!readOnly && <SubmitButton>{tr("Сохранить и продолжить")}</SubmitButton>}</form> : <p className="case-feedback">{tr("Компания пока не опубликовала условия. Согласия не запрашиваются и не записываются.")}</p>}
    <form action={signOutAction} className="auth-signout"><button>{tr("Выйти из аккаунта")}</button></form>
  </AuthFrame>;
}
