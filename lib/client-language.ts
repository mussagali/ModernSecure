export type ClientLanguage = "ru" | "kk";

export const clientLanguageCookie = "ui_language";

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
  ["Юридическая консультация", "Заңгерлік кеңес"],
  ["Проверка договора", "Шартты тексеру"],
  ["Досудебное урегулирование", "Сотқа дейін реттеу"],
  ["Подготовка обращения в суд", "Сотқа жүгінуге дайындық"],
  ["Обращение принято", "Өтініш қабылданды"],
  ["Изучение материалов", "Материалдарды зерделеу"],
  ["Консультация", "Кеңес беру"],
  ["Рекомендации переданы", "Ұсыныстар берілді"],
  ["Получение договора", "Шартты алу"],
  ["Анализ условий", "Шарт талаптарын талдау"],
  ["Уточнение вопросов", "Сұрақтарды нақтылау"],
  ["Заключение передано", "Қорытынды берілді"],
  ["Сбор материалов", "Материалдарды жинау"],
  ["Подготовка претензии", "Талап-хатты дайындау"],
  ["Согласование с клиентом", "Клиентпен келісу"],
  ["Направление и ожидание ответа", "Жіберу және жауап күту"],
  ["Результат зафиксирован", "Нәтиже тіркелді"],
  ["Анализ ситуации", "Жағдайды талдау"],
  ["Сбор доказательств", "Дәлелдемелерді жинау"],
  ["Подготовка документов", "Құжаттарды дайындау"],
  ["Комплект документов передан", "Құжаттар топтамасы берілді"],
  ["Описание ситуации и вопросы", "Жағдайдың сипаттамасы және сұрақтар"],
  ["Материалы по вопросу", "Мәселе бойынша материалдар"],
  ["Договор для проверки", "Тексеруге арналған шарт"],
  ["Приложения и дополнительные соглашения", "Қосымшалар және қосымша келісімдер"],
  ["Вопросы и переписка по договору", "Шарт бойынша сұрақтар мен хат алмасу"],
  ["Документы об обязательствах сторон", "Тараптардың міндеттемелері туралы құжаттар"],
  ["Подтверждающие материалы", "Растайтын материалдар"],
  ["Переписка и предыдущие обращения", "Хат алмасу және бұрынғы өтініштер"],
  ["Документы по предмету обращения", "Өтініш мәселесі бойынша құжаттар"],
  ["Доказательства и расчёты", "Дәлелдемелер және есептеулер"],
  ["Досудебная переписка", "Сотқа дейінгі хат алмасу"],
  ["Ранее полученные судебные документы", "Бұрын алынған сот құжаттары"],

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
