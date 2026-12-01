import { cache } from "react";
import { clientLanguage } from "./client-language";
import { createClient } from "./supabase/server";

export const getClientLanguage = cache(async () => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return "ru";

  const { data, error } = await supabase.from("profiles").select("locale").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Не удалось загрузить язык аккаунта");
  return clientLanguage(data?.locale);
});
