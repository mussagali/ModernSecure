import type { SupabaseClient } from "@supabase/supabase-js";
import type { CaseChatEventKind } from "./case-chat-event";

export type CaseMessageRow = {
  id: string; sender_user_id: string; body: string; created_at: string;
  event_kind?: CaseChatEventKind | null; event_target_id?: string | null;
};
type Attachment = { id: string; original_name: string; size_bytes: number; detected_mime_type: string | null; position: number };
export type CaseMessage = CaseMessageRow & { message_attachments: Attachment[] };
export type MessageCursor = { created_at: string; id: string };

// PostgreSQL keeps microseconds while Date.parse truncates to milliseconds.
function exactMessageTime(value: string) {
  const fraction = value.match(/\.(\d+)/)?.[1] ?? "";
  return Date.parse(value) * 1000 + Number(fraction.padEnd(6, "0").slice(3, 6));
}

export function compareCaseMessages(first: MessageCursor, second: MessageCursor) {
  return exactMessageTime(first.created_at) - exactMessageTime(second.created_at) || first.id.localeCompare(second.id);
}

export async function attachCaseMessageFiles(supabase: SupabaseClient, rows: CaseMessageRow[]): Promise<CaseMessage[]> {
  if (!rows.length) return [];
  const { data, error } = await supabase.from("message_attachments")
    .select("id, message_id, original_name, size_bytes, detected_mime_type, position")
    .in("message_id", rows.map((message) => message.id));
  if (error) throw new Error("Не удалось загрузить вложения переписки");
  const byMessage = new Map<string, Attachment[]>();
  for (const { message_id, ...attachment } of (data ?? []) as Array<Attachment & { message_id: string }>) {
    const list = byMessage.get(message_id) ?? [];
    list.push(attachment);
    byMessage.set(message_id, list);
  }
  return rows.map((message) => ({
    ...message,
    message_attachments: (byMessage.get(message.id) ?? []).sort((a, b) => a.position - b.position),
  }));
}
