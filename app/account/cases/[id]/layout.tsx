import type { Metadata } from "next";
import { AccountHeader } from "../../../../components/AccountHeader";
import { getUiText } from "../../../../lib/client-language-server";
import Link from "next/link";
import { CaseTabs } from "../../../../components/CaseTabs";
import { requireClientCase } from "../../../../lib/client-case";
import { clientLabel, clientText } from "../../../../lib/client-language";
import { getClientLanguage } from "../../../../lib/client-language-server";

export async function generateMetadata(): Promise<Metadata> { return { title: clientText(await getClientLanguage(), "Дело | Современная защита", "Іс | Современная защита") }; }

export default async function ClientCaseLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const tr = await getUiText();

  const { id } = await params;
  const { supabase, userId, clientId, item } = await requireClientCase(id);
  const [{ count: unreadCount }, { data: caseChoices, error: choicesError }, language] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("recipient_user_id", userId).is("read_at", null),
    supabase.from("cases").select("id, case_number, title")
      .eq("client_id", clientId).order("updated_at", { ascending: false }).order("id").limit(8),
    getClientLanguage(),
  ]);
  if (choicesError) throw new Error(tr("Не удалось загрузить список дел"));
  const root = `/account/cases/${id}`;
  const t = (ru: string, kk: string) => clientText(language, ru, kk);
  return <main className="account-page">
    <AccountHeader unreadCount={unreadCount ?? 0} />
    <div className="account-content account-detail"><div className="account-case-topline"><Link href="/account/select-case" className="account-back">{t("Все дела", "Барлық істер")}</Link>{caseChoices && caseChoices.length > 1 && <details className="account-case-switcher"><summary>{t("Дело", "Іс")} № {item.case_number}</summary><nav aria-label={t("Переключить дело", "Істі ауыстыру")}><p>{t("Ваши дела", "Сіздің істеріңіз")}</p>{caseChoices.map((choice) => <Link key={choice.id} href={`/account/cases/${choice.id}`} prefetch={false} aria-current={choice.id === id ? "page" : undefined}><span>№ {choice.case_number}</span><strong>{clientLabel(language, choice.title)}</strong></Link>)}<Link href="/account/select-case">{t("Найти другое дело", "Басқа істі табу")}</Link></nav></details>}</div><div className="client-case-heading"><div><h1>{clientLabel(language, item.title)}</h1><p className="case-number-label">{t("Дело", "Іс")} № {item.case_number}</p></div><p className="account-case-status">{item.is_suspended ? t("Приостановлено", "Уақытша тоқтатылды") : item.status === "open" ? t("В работе", "Жүргізілуде") : item.status === "closed" ? t("Завершено", "Аяқталды") : t("Отменено", "Тоқтатылды")}</p></div>
      <CaseTabs root={root} caseNumber={item.case_number} language={language} />
      {children}
    </div>
  </main>;
}
