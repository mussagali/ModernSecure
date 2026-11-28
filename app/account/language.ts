"use server";

import { cookies } from "next/headers";
import { clientLanguageCookie } from "../../lib/client-language";

export async function setClientLanguage(form: FormData) {
  const language = form.get("language");
  if (language !== "ru" && language !== "kk") return;
  (await cookies()).set(clientLanguageCookie, language, {
    path: "/account",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}
