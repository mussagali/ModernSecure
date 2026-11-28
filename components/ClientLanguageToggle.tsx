import { setClientLanguage } from "../app/account/language";
import type { ClientLanguage } from "../lib/client-language";

export function ClientLanguageToggle({ language }: { language: ClientLanguage }) {
  return <form action={setClientLanguage}>
    <button type="submit" className="client-language-button" name="language" value={language === "ru" ? "kk" : "ru"}
      lang={language === "ru" ? "kk" : "ru"} aria-label={language === "ru" ? "Қазақ тілі" : "Русский язык"}>{language === "ru" ? "ҚАЗ" : "РУС"}</button>
  </form>;
}
