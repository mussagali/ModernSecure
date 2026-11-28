"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { NavIcon, type NavIconName } from "./NavIcon";
import { clientText, type ClientLanguage } from "../lib/client-language";

const tabs: { suffix: string; label: string; kazakh: string; icon: NavIconName }[] = [
  { suffix: "", label: "Обзор", kazakh: "Шолу", icon: "home" },
  { suffix: "/tasks", label: "Задачи", kazakh: "Тапсырмалар", icon: "tasks" },
  { suffix: "/documents", label: "Документы", kazakh: "Құжаттар", icon: "documents" },
  { suffix: "/messages", label: "Сообщения", kazakh: "Хабарламалар", icon: "messages" },
  { suffix: "/payments", label: "Оплаты", kazakh: "Төлемдер", icon: "payments" },
];

const staffTabs = [...tabs, { suffix: "/notes", label: "Заметки команды", kazakh: "Топ жазбалары", icon: "notes" as NavIconName }];

export function CaseTabs({ root, staff, caseNumber, language = "ru" }: { root: string; staff?: boolean; caseNumber: string; language?: ClientLanguage }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const revealCurrentTab = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active || nav.scrollWidth <= nav.clientWidth) return;
      nav.scrollLeft += active.getBoundingClientRect().left - nav.getBoundingClientRect().left
        - (nav.clientWidth - active.offsetWidth) / 2;
    };
    revealCurrentTab();
    const observer = new ResizeObserver(revealCurrentTab);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);
  return <nav ref={navRef} className={staff ? "staff-case-nav" : "case-nav"} aria-label={clientText(language, `Разделы дела № ${caseNumber}`, `№ ${caseNumber} істің бөлімдері`)}>
    {(staff ? staffTabs : tabs).map((tab) => {
      const href = `${root}${tab.suffix}`;
      const active = pathname === href;
      return <Link key={href} href={href} aria-current={active ? "page" : undefined}><NavIcon name={tab.icon} size={17} /><span>{clientText(language, tab.label, tab.kazakh)}</span></Link>;
    })}
  </nav>;
}
