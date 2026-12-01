export type ClientLanguage = "ru" | "kk";

export function clientLanguage(value: unknown): ClientLanguage {
  return value === "kk" ? "kk" : "ru";
}

export function clientText(language: ClientLanguage, russian: string, kazakh: string) {
  return language === "kk" ? kazakh : russian;
}

const kazakhMonths = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const calendarDate = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Almaty" });
const almatyTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Almaty" });

export function clientDate(value: string, language: ClientLanguage, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) {
  const date = new Date(value);
  if (options.hour) return almatyTime.format(date);
  // Some WebViews have no Kazakh locale data in Intl.
  if (language === "kk") {
    const parts = Object.fromEntries(calendarDate.formatToParts(date).map(({ type, value }) => [type, value]));
    return `${Number(parts.day)} ${kazakhMonths[Number(parts.month) - 1]}${options.year ? ` ${parts.year} ж.` : ""}`;
  }
  return new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "Asia/Almaty" }).format(date);
}

export function paymentDaysUntil(date: string, now = new Date()) {
  const today = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Almaty" }).format(now);
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
}

// Staff-authored text stays in the language in which it was entered.
const referenceTranslations = new Map([
  ["Банкротство через суд", "Сот арқылы банкроттық"],
  ["Судебное банкротство", "Сот арқылы банкроттық"],
  ["Договор подписан", "Шартқа қол қойылды"],
  ["Документы собраны", "Құжаттар жиналды"],
  ["Заявление подано в суд", "Өтініш сотқа берілді"],
  ["Суд рассматривает заявление", "Сот өтінішті қарап жатыр"],
  ["Судебное заседание", "Сот отырысы"],
  ["Освобождение от долгов", "Қарыздардан босату"],
  ["Справка с места работы", "Жұмыс орнынан анықтама"],
  ["Заявление в суд", "Сотқа өтініш"],
  ["Удостоверение личности", "Жеке куәлік"],
  ["Сообщим, как только суд назначит дату заседания.", "Сот отырыс күнін тағайындаған бойда хабарлаймыз."],
  ["Суд проверяет документы. О дате заседания сообщим в уведомлении и в чате.", "Сот құжаттарды тексеріп жатыр. Отырыс күні туралы хабарламада және чатта хабарлаймыз."],
  ["Дату сообщим", "Күнін хабарлаймыз"],
  ["Итог процедуры", "Рәсімнің қорытындысы"],
]);

export function clientLabel(language: ClientLanguage, value: string) {
  return language === "kk" ? referenceTranslations.get(value) ?? value : value;
}

export function clientStageLabel(language: ClientLanguage, title: string) {
  // The final stage is part of the process. Its actual result comes from the case record.
  if (/^(освобождение от долгов|қарыздардан босату)[.!]?$/iu.test(title.trim())) {
    return clientText(language, "Итог процедуры", "Рәсімнің қорытындысы");
  }
  return clientLabel(language, title);
}
