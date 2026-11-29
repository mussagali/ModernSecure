import { clientLabel, type ClientLanguage } from "./client-language";

// Match only known system notification kinds/titles. Staff-authored bodies stay unchanged.
const titles: Record<string, Record<string, string>> = {
  task_deadline: { "Срок задачи сегодня": "Тапсырманың мерзімі бүгін", "Срок задачи завтра": "Тапсырманың мерзімі ертең" },
  message: { "Новое сообщение по делу": "Іс бойынша жаңа хабарлама" },
  task_review: { "Задача выполнена": "Тапсырма орындалды", "Задача возвращена": "Тапсырма түзетуге қайтарылды" },
  document_review: { "Документ принят": "Құжат қабылданды", "Документ возвращён": "Құжат түзетуге қайтарылды" },
  document_request: { "Документы по новому делу": "Жаңа іс бойынша құжаттар" },
  stage: { "Этап дела обновлён": "Істің кезеңі жаңартылды" },
  case_status: { "Дело завершено": "Іс аяқталды", "Дело отменено": "Іс тоқтатылды", "Дело возобновлено": "Іс қайта басталды" },
};
const prefixes: Record<string, [string, string][]> = {
  task: [["Новая задача: ", "Жаңа тапсырма: "]],
  task_cancelled: [["Задача отменена: ", "Тапсырмадан бас тартылды: "]],
  document_request: [["Запрошен документ: ", "Сұратылған құжат: "]],
  document_request_closed: [["Документ больше не требуется: ", "Құжат енді қажет емес: "], ["Запрос документа отменён: ", "Құжат сұрау тоқтатылды: "]],
};
export function clientNotificationTitle(language: ClientLanguage, notice: { kind: string | null; title: string }) {
  if (language !== "kk") return notice.title;
  const kind = notice.kind ?? "";
  const exact = titles[kind]?.[notice.title];
  if (exact) return exact;
  for (const [ru, kk] of prefixes[kind] ?? []) {
    if (notice.title.startsWith(ru)) return kk + clientLabel(language, notice.title.slice(ru.length));
  }
  return notice.title;
}
