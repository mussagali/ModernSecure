"use server";

import { cookies } from "next/headers";
import { clientLanguageCookie } from "../../lib/client-language";

export async function setClientLanguage(form: FormData) {
  const language = form.get("language");
  if (language !== "ru" && language !== "kk") return;
  const jar = await cookies();
  jar.set("client_language", "", { path: "/account", maxAge: 0 });
  jar.set(clientLanguageCookie, language, {
    path: "/",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}
