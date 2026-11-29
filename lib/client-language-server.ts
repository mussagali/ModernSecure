import { cookies } from "next/headers";
import { clientLanguage, clientLanguageCookie } from "./client-language";

export async function getClientLanguage() {
  const jar = await cookies();
  return clientLanguage(jar.get(clientLanguageCookie)?.value ?? jar.get("client_language")?.value);
}

export async function getUiText() {
  const language = await getClientLanguage();
  const { uiText } = await import('./ui-text');
  return (text: string) => uiText(language, text);
}
