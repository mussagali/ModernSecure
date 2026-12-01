"use client";

import { useId, useRef, useState } from "react";
import { clientText, type ClientLanguage } from "../lib/client-language";
import { ReferenceIcon as Icon, type ReferenceIconName } from "./ReferenceIcon";

export function ClientPaymentSheet({ language, amount, subtitle, details, label, invoice }: {
  language: ClientLanguage; amount: string; subtitle: string; details?: string | null; label: string;
  invoice?: { caseId: string; installmentId: string; version: string; amountMinor: string; key: string };
}) {
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [showDetails, setShowDetails] = useState(false);
  const methods: { title: string; description: string; icon: ReferenceIconName; available: boolean }[] = [
    { title: "Kaspi.kz", description: t("Оплата в приложении Kaspi", "Kaspi қосымшасында төлеу"), icon: "CreditCard", available: false },
    { title: t("Банковская карта", "Банк картасы"), description: "Visa, Mastercard", icon: "CreditCard", available: false },
    { title: invoice ? t("Счёт по реквизитам", "Деректемелер бойынша шот") : t("Перевод по реквизитам", "Деректемелер бойынша аударым"), description: t("Банковский перевод", "Банк аударымы"), icon: "Landmark", available: Boolean(details?.trim()) },
  ];

  return <>
    <button className="client-primary" type="button" onClick={() => { setShowDetails(false); dialog.current?.showModal(); }}>{label}</button>
    <dialog ref={dialog} className="client-payment-sheet" aria-labelledby={titleId} onClick={(event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div className="client-payment-sheet-body">
        <div className="client-split">
          <div><h2 id={titleId}>{t(`Оплата ${amount}`, `${amount} төлеу`)}</h2><p>{subtitle}</p></div>
          <form method="dialog"><button className="client-icon-button" aria-label={t("Закрыть", "Жабу")}><Icon name="X" /></button></form>
        </div>
        <p>{t("Способ оплаты", "Төлем тәсілі")}</p>
        <ul className="client-payment-methods">{methods.map((method) => <li key={method.title} data-available={method.available}>
          <span className="client-round"><Icon name={method.icon} size={18} /></span>
          <div><strong>{method.title}</strong><small>{method.available ? method.description : t("Пока недоступно", "Әзірге қолжетімсіз")}</small></div>
        </li>)}</ul>
        {details?.trim() ? <>
          {invoice && <form action="/api/bank-invoices" method="post" encType="multipart/form-data">
            {Object.entries(invoice).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
            <button className="client-primary" type="submit">{t("Скачать счёт PDF", "PDF шотты жүктеу")}</button>
          </form>}
          <button className="client-primary" type="button" aria-expanded={showDetails} onClick={() => setShowDetails(!showDetails)}>{showDetails ? t("Скрыть реквизиты", "Деректемелерді жасыру") : t("Показать реквизиты", "Деректемелерді көрсету")}</button>
          {showDetails && <p className="client-payment-details">{details}</p>}
          <p className="client-payment-note">{t("После перевода отправьте чек на проверку в разделе «Оплата».", "Аударымнан кейін түбіртекті «Төлем» бөлімінде тексеруге жіберіңіз.")}</p>
        </> : <p className="client-payment-note">{t("Уточните способ оплаты у сотрудника компании.", "Төлем тәсілін компания қызметкерінен нақтылаңыз.")}</p>}
      </div>
    </dialog>
  </>;
}
