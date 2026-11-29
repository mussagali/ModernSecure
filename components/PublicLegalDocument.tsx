import { ClientLanguageToggle } from "./ClientLanguageToggle";
import Link from "next/link";
import { getUiText, getClientLanguage } from "../lib/client-language-server";
import Image from "next/image";
import { createClient } from "@supabase/supabase-js";
import { createClient as createSessionClient } from "../lib/supabase/server";
import { ReferenceIcon } from "./ReferenceIcon";
import "../app/legal-reference.css";

// Server component: only the currently published legal text is returned to visitors.
export async function PublicLegalDocument({ type }: { type: "terms" | "privacy" }) {
  const tr = await getUiText();
  const language = await getClientLanguage();

  const title = type === "terms" ? tr("Условия использования") : tr("Политика конфиденциальности");
  // Public legal pages must work before login and without privileged credentials.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const db = key && url ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  const result = db ? await db.from("legal_documents").select("title,body,version,published_at")
    .eq("document_type", type).eq("is_current", true).maybeSingle() : null;
  const document = result?.data;
  // Session state only selects a return link; public document access never depends on it.
  const session = db ? await createSessionClient() : null;
  const auth = session ? await session.auth.getClaims() : null;
  const returnHref = auth?.data?.claims?.sub ? "/account" : "/login";
  return <main className="legal-page reference-legal"><div className="legal-layout">
    <header className="legal-header">
      <Link href={returnHref} className="legal-brand"><Image src="/reference/logo.png" alt="" width={40} height={44} unoptimized /><span>Современная<br />защита</span></Link>
      <Link href={returnHref} className="legal-return"><ReferenceIcon name="ArrowRight" /><span>{returnHref === "/account" ? tr("В кабинет") : tr("К входу")}</span></Link>
    </header>
    <div className="legal-language"><ClientLanguageToggle language={language} /></div>
    <nav className="legal-tabs" aria-label={tr("Правовая информация")}><Link href="/terms" aria-current={type === "terms" ? "page" : undefined}>{tr("Условия использования")}</Link><Link href="/privacy" aria-current={type === "privacy" ? "page" : undefined}>{tr("Конфиденциальность")}</Link></nav>
    <article className="legal-document">
      <div className="legal-document-heading"><span className="legal-document-icon"><ReferenceIcon name={type === "terms" ? "FileText" : "ShieldCheck"} /></span><h1 lang={document ? "ru" : language}>{document?.title || title}</h1></div>
      {document ? <><p className="legal-version">{tr("Версия ")}{document.version}</p>{language === "kk" && <p className="legal-notice" lang="kk">Құжаттың қолданыстағы редакциясы орыс тілінде жарияланған.</p>}<div className="legal-body" lang="ru">{document.body}</div></>
        : <p className="legal-notice" role="status">{result?.error || !db ? tr("Не удалось загрузить документ. Попробуйте открыть страницу позже.") : tr("Документ ещё не опубликован компанией. Обратитесь к администратору за действующей редакцией.")}</p>}
    </article>
    </div>
  </main>;
}
