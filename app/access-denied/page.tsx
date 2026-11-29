import { AuthFrame } from "../../components/AuthFrame";
import { getUiText } from "../../lib/client-language-server";
import { signOutAction } from "../account/actions";

export default async function AccessDeniedPage() {
  const tr = await getUiText();

  return <AuthFrame title={tr("Доступ приостановлен")} description={tr("Обратитесь к администратору компании, чтобы уточнить статус вашего аккаунта.")}>
    <form action={signOutAction} className="auth-signout"><button type="submit">{tr("Выйти из аккаунта")}</button></form>
  </AuthFrame>;
}
