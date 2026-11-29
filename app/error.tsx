"use client";
import { useUiText } from "../components/UiLanguage";

import Link from "next/link";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const tr = useUiText();

  return <section className="recovery-panel" role="alert">

    <h1>{tr("Попробуем ещё раз?")}</h1>
    <p>{tr("Проверьте подключение к интернету и повторите загрузку. Если ошибка останется, обратитесь к сотруднику через раздел «Помощь».")}</p>
    <div className="recovery-actions"><button onClick={() => retry()}>{tr("Повторить загрузку")}</button><Link href="/account">{tr("В кабинет")}</Link><Link href="/account/help">{tr("Помощь")}</Link></div>
  </section>;
}
