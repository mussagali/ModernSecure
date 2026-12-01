"use server";

import { revalidatePath } from "next/cache";
import { requireAccountApproval } from "../../lib/account-access";
import { createClient } from "../../lib/supabase/server";

export async function setClientLanguage(form: FormData) {
  const language = form.get("language");
  if (language !== "ru" && language !== "kk") return;
  const supabase = await createClient({ allowStaffSession: false });
  await requireAccountApproval(supabase);
  const { error } = await supabase.rpc("update_client_locale", { p_locale: language });
  if (error) throw new Error("Не удалось сохранить язык аккаунта");
  revalidatePath("/account", "layout");
}
