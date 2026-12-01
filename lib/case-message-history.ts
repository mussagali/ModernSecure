import { attachCaseMessageFiles, type CaseMessageRow, type MessageCursor } from "./case-message-rows";
import type { createClient } from "./supabase/server";

export async function loadInitialCaseMessages(
  supabase: Awaited<ReturnType<typeof createClient>>, caseId: string,
) {
  const { data, error } = await supabase.rpc("case_message_page", {
    p_case_id: caseId, p_before_created_at: null, p_before_id: null, p_limit: 51,
  });
  if (error) throw new Error("Не удалось загрузить переписку");
  const rows = (data ?? []) as CaseMessageRow[];
  const shown = rows.slice(0, 50).reverse();
  const messages = await attachCaseMessageFiles(supabase, shown);
  return {
    messages,
    olderCursor: rows.length > 50 && shown[0]
      ? { created_at: shown[0].created_at, id: shown[0].id } satisfies MessageCursor
      : null,
  };
}
