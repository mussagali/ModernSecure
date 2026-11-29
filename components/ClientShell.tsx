"use client";
import { useUiText } from "./UiLanguage";

import Link from "next/link";
import { useChatViewport } from "./useChatViewport";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useNavigationDrawer } from "./useNavigationDrawer";
import { ReferenceIcon as Icon, type ReferenceIconName } from "./ReferenceIcon";
import { signOutAction } from "../app/account/actions";
import { isClientNavigationActive } from "../lib/client-navigation";
import { clientText, type ClientLanguage } from "../lib/client-language";
import { ClientLanguageToggle } from "./ClientLanguageToggle";

type Entry = [string, string, ReferenceIconName];
export function ClientShell({ children, caseId, unreadCount = 0, unreadMessages = 0, language }: { children: React.ReactNode; caseId?: string; unreadCount?: number; unreadMessages?: number; language: ClientLanguage }) {
  const tr = useUiText();

  const path = usePathname();
  // The authenticated parent layout is dynamic; query changes must also update navigation.
  const portalPage = path === "/account" || /^\/account\/cases\/[^/]+(?:\/payments)?$/.test(path);
  const chatPage = /\/cases\/[^/]+\/messages$/.test(path);
  const viewportRef = useChatViewport(chatPage);
  const section = useSearchParams().get("section");
  const { menuOpen, setMenuOpen, toggleRef, sidebarRef } = useNavigationDrawer();
  const currentId = path.match(/^\/account\/cases\/([^/]+)/)?.[1] ?? caseId;
  const caseLink = (section: string) => currentId ? `/account/cases/${currentId}/${section}` : `/account/select-case?section=${section}`;
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const mobile: Entry[] = [
    ["/account", t("Главная", "Басты бет"), "House"],
    [currentId ? `/account/cases/${currentId}` : "/account/select-case", t("Дело", "Іс"), "BriefcaseBusiness"],
    [caseLink("payments"), t("Оплата", "Төлем"), "CreditCard"],
    [caseLink("messages"), t("Чат", "Чат"), "MessageCircle"],
  ];
  const groups: Entry[][] = [
    [["/account", t("Главная", "Басты бет"), "House"], ["/account/select-case", t("Мои дела", "Менің істерім"), "BriefcaseBusiness"], [caseLink("tasks"), t("Задачи", "Тапсырмалар"), "ListChecks"], [caseLink("documents"), t("Документы", "Құжаттар"), "FileLock2"], [caseLink("messages"), t("Чат с юристом", "Заңгермен чат"), "MessageCircle"], [caseLink("payments"), t("Договор и оплаты", "Шарт және төлемдер"), "CreditCard"]],
    [["/account/help", t("Ответы на вопросы", "Сұрақтарға жауаптар"), "BadgeHelp"], ["/account/contacts", t("Контакты", "Байланыс"), "Contact"]],
    [["/account/profile", t("Настройки", "Баптаулар"), "Settings"], ["/account/notifications", t("Уведомления", "Хабарландырулар"), "Bell"]],
  ];
  return <div ref={viewportRef} className="client-app sovz" lang={language} data-portal={portalPage} data-chat={chatPage}>
    <a className="skip-link" href="#client-content">{t("К содержимому", "Мазмұнға өту")}</a>
    <button ref={toggleRef} aria-controls="workspace-navigation" className="sovz-menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? t("Закрыть меню", "Мәзірді жабу") : t("Открыть меню", "Мәзірді ашу")} aria-expanded={menuOpen}>{menuOpen ? <Icon name="X" /> : <Icon name="Menu" />}</button>
    {menuOpen && <button tabIndex={-1} className="sovz-menu-backdrop" aria-label={t("Закрыть меню", "Мәзірді жабу")} onClick={() => setMenuOpen(false)} />}
    <aside ref={sidebarRef} id="workspace-navigation" className={`sovz-sidebar ${menuOpen ? "is-open" : ""}`}>
      <Link href="/account" className="sovz-brand" onClick={() => setMenuOpen(false)}><Image src="/reference/logo.png" alt="" width={40} height={40} unoptimized /><span>Современная<br />защита</span></Link>
      <nav aria-label={t("Кабинет клиента", "Клиент кабинеті")}>{groups.map((group, index) => <div className="sovz-nav-group" key={index}>{group.map(([href, label, icon]) => <Link key={href} href={href} onClick={() => setMenuOpen(false)} aria-current={isClientNavigationActive(path, section, href) ? "page" : undefined}><Icon name={icon} /><span>{label}</span>{icon === "Bell" && unreadCount > 0 && <small>{unreadCount}</small>}</Link>)}</div>)}<form action={signOutAction}><button className="sovz-signout"><Icon name="LogOut" /><span>{t("Выход", "Шығу")}</span></button></form></nav>
      <ClientLanguageToggle language={language} />
    </aside>
    <div className="sovz-workspace">
      <div className="sovz-columns"><div id="client-content" className="sovz-main">{children}</div></div>
      <footer className="sovz-footer"><Link href="/privacy">{tr("Политика конфиденциальности")}</Link><Link href="/consent?view=1">{tr("Согласие на обработку персональных данных")}</Link><Link href="/terms">{tr("Пользовательское соглашение")}</Link></footer>
    </div>
    <nav className="client-mobile-nav" aria-label={t("Основные разделы", "Негізгі бөлімдер")}>{mobile.map(([href, label, icon], index) => {
      const active = index === 1
        ? (path === "/account/select-case" && !["payments", "messages"].includes(section ?? "")) || (/^\/account\/cases\/[^/]+(?:\/(?:documents|history|tasks))?$/.test(path))
        : isClientNavigationActive(path, section, href);
      const badge = index === 3 && currentId === caseId ? unreadMessages : 0;
      return <Link href={href} key={icon} aria-current={active ? "page" : undefined} aria-label={badge ? t(`Чат, непрочитанных: ${badge}`, `Чат, оқылмағаны: ${badge}`) : undefined}>
        <span className="client-nav-icon"><Icon name={icon} size={19} />{badge > 0 && <b aria-hidden="true">{badge > 99 ? "99+" : badge}</b>}</span><span>{label}</span>
      </Link>;
    })}</nav>
  </div>;
}
