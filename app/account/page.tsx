import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClientLanguageToggle } from "../../components/ClientLanguageToggle";
import { ReferenceIcon as Icon } from "../../components/ReferenceIcon";
import { clientText } from "../../lib/client-language";
import { getClientLanguage } from "../../lib/client-language-server";
import { createClient } from "../../lib/supabase/server";
import ClientCaseOverview from "./cases/[id]/CaseOverview";
import { signOutAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: clientText(await getClientLanguage(), "Личный кабинет | Современная защита", "Жеке кабинет | Современная защита") };
}

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect("/login");

  const [profile, client, language] = await Promise.all([
    supabase.from("profiles").select("email, display_name").eq("user_id", userId).maybeSingle(),
    supabase.from("clients").select("id, full_name").eq("user_id", userId).maybeSingle(),
    getClientLanguage(),
  ]);
  const cases = client.data
    ? await supabase.from("cases").select("id", { count: "exact" }).eq("client_id", client.data.id)
      .order("updated_at", { ascending: false }).order("id").limit(1)
    : null;
  const name = (profile.data?.display_name || client.data?.full_name)?.trim().split(/\s+/)[0];
  const id = cases?.data?.[0]?.id;
  const t = (ru: string, kk: string) => clientText(language, ru, kk);

  return <main className="client-portal client-portal-home">
    <header className="client-portal-header">
      <div>{name && <p>{t("Здравствуйте,", "Сәлеметсіз бе,")}</p>}<h1>{name || t("Личный кабинет", "Жеке кабинет")}</h1></div>
      <div className="client-header-actions">
        <ClientLanguageToggle language={language} />
        <Link className="client-round client-profile-link" href="/account/more" aria-label={t("Профиль и настройки", "Профиль және баптаулар")}>
          {name?.slice(0, 1).toLocaleUpperCase(language) || <Icon name="User" />}
        </Link>
      </div>
    </header>
    {profile.error || client.error || cases?.error ? <section className="client-surface" role="alert"><h2>{t("Не удалось загрузить кабинет", "Кабинетті жүктеу мүмкін болмады")}</h2><p>{t("Обновите страницу и попробуйте ещё раз.", "Бетті жаңартып, қайта көріңіз.")}</p></section>
      : id ? <>
        <ClientCaseOverview params={Promise.resolve({ id })} home />
        {(cases?.count ?? 0) > 1 && <Link className="client-inline-link" href="/account/select-case">{t("Все мои дела", "Барлық істерім")}</Link>}
      </> : <section className="client-surface">
        <h2>{client.data ? t("Пока нет дел", "Әзірге іс жоқ") : t("Аккаунт пока не подключён", "Аккаунт әлі байланыстырылмаған")}</h2>
        <p>{client.data ? t("Дело появится здесь, когда сотрудник его добавит.", "Қызметкер істі қосқаннан кейін ол осы жерде көрінеді.") : t("Сотрудник свяжет аккаунт с вашей карточкой клиента.", "Қызметкер аккаунтты клиент карточкасымен байланыстырады.")}</p>
        {!client.data && <form action={signOutAction}><button type="submit" className="client-primary">{t("Сменить аккаунт", "Аккаунтты ауыстыру")}</button></form>}
      </section>}
  </main>;
}
