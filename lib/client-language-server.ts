import { cookies } from "next/headers";
import { clientLanguage, clientLanguageCookie } from "./client-language";

export async function getClientLanguage() {
  return clientLanguage((await cookies()).get(clientLanguageCookie)?.value);
}
