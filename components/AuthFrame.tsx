import { ClientLanguageToggle } from "./ClientLanguageToggle";
import { getClientLanguage } from "../lib/client-language-server";
import type { ReactNode } from "react";
import { getUiText } from "../lib/client-language-server";
import Image from "next/image";
import Link from "next/link";

export async function AuthFrame({ children, title, description, wide = false }: {
  children: ReactNode; title: string; description: string; wide?: boolean;
}) {
  const tr = await getUiText();
  const language = await getClientLanguage();

  return <main className={`auth-page auth-reference${wide ? " auth-page-wide" : ""}`}>
    <div className="auth-reference-grid">
      <aside className="auth-reference-brand" aria-label={tr("Современная защита, Казахстан")}>
        <Image src="/reference/logo.png" alt="" width={200} height={220} priority unoptimized />
        <p className="auth-reference-name">Современная<br />защита</p>
        <p className="auth-reference-location">{tr("Юридическая компания")}<br />{tr("Казахстан")}</p>
      </aside>
      <div className="auth-reference-column">
        <div className="auth-language"><ClientLanguageToggle language={language} /></div>
        <section className="auth-main" aria-labelledby="auth-title">
          <div className="auth-content">
            <Link className="auth-reference-mark" href="/login" aria-label={tr("Современная защита — вход в аккаунт")}><Image src="/reference/logo.png" alt="" width={76} height={84} priority unoptimized /></Link>
            <h1 id="auth-title">{tr(title)}</h1>
            <p className="auth-description">{tr(description)}</p>
            {children}
          </div>
        </section>
        <footer className="auth-footer"><nav aria-label={tr("Правовая информация")}><Link href="/terms">{tr("Условия использования")}</Link><Link href="/privacy">{tr("Конфиденциальность")}</Link><Link href="/support">{tr("Поддержка")}</Link><Link href="/delete-account">{tr("Удаление аккаунта")}</Link></nav></footer>
      </div>
    </div>
  </main>;
}
