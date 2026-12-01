import { clientText, type ClientLanguage } from "./client-language";

const labels = {
  stage_published: ["Этап дела обновлён", "Іс кезеңі жаңартылды"],
  document_requested: ["Запрошен документ", "Құжат сұралды"],
  document_accepted: ["Файл принят", "Файл қабылданды"],
  document_returned: ["Файл нужно исправить", "Файлды түзету қажет"],
  payment_confirmed: ["Оплата подтверждена", "Төлем расталды"],
} as const;

export type CaseChatEventKind = keyof typeof labels;

export function caseChatEventLabel(kind: CaseChatEventKind, language: ClientLanguage) {
  const [russian, kazakh] = labels[kind];
  return clientText(language, russian, kazakh);
}

export function caseChatEventHref(kind: CaseChatEventKind, targetId: string, caseId: string, viewer: "staff" | "client") {
  const root = `/${viewer === "staff" ? "staff" : "account"}/cases/${caseId}`;
  if (kind === "stage_published") return viewer === "staff" ? root : `${root}/history`;
  if (kind === "payment_confirmed") return `${root}/payments#payment-${targetId}`;
  return `${root}/documents${viewer === "client" ? `?request=${targetId}` : ""}#request-${targetId}`;
}
