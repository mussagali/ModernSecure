"use client";
import { useUiText } from "./UiLanguage";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./Brand";
import { NavIcon } from "./NavIcon";
import { UnreadNotificationsLink } from "./UnreadNotificationsLink";
export function AccountHeader({ unreadCount = 0 }: { unreadCount?: number }) {
  const tr = useUiText();

  const path = usePathname();
  return <header className="account-header client-header"><div className="account-header-top"><Brand href="/account" /><div className="client-mode-switch"><span><NavIcon name="clients" size={17} /> {tr(" Кабинет клиента")}</span></div><div className="client-header-tools">
    <UnreadNotificationsLink href="/account/notifications" label={tr("Уведомления")} icon={<NavIcon name="notifications" />} initialCount={unreadCount} active={path === "/account/notifications"} />
    <Link className="client-avatar" href="/account/profile" aria-label={tr("Профиль")} aria-current={path === "/account/profile" ? "page" : undefined}><NavIcon name="clients" /></Link>
  </div></div></header>;
}
