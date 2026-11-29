import type { Metadata } from "next";
import { clientText } from "../../lib/client-language";
import { MobilePush } from "../../components/MobilePush";
import { getUiText } from "../../lib/client-language-server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { getStaffStatus } from "../../lib/staff";
import { workspaceDestination } from "../../lib/workspace-destination";
import { requireAccountApproval } from "../../lib/account-access";
import { getClientLanguage } from "../../lib/client-language-server";

import { ClientDataSync } from "../../components/ClientDataSync";
import { ClientShell } from "../../components/ClientShell";

export async function generateMetadata(): Promise<Metadata> { return { title: clientText(await getClientLanguage(), "Личный кабинет | Современная защита", "Жеке кабинет | Современная защита") }; }

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const tr = await getUiText();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (auth?.claims?.sub) {
    const { staff, error: staffError } = await getStaffStatus(supabase);
    if (staffError) throw new Error(tr("Не удалось проверить роль аккаунта"));
    if (staff) redirect(workspaceDestination(staff));
    await requireAccountApproval(supabase);
    const { data, error } = await supabase.rpc("client_consent_status");
    if (error) throw new Error(tr("Не удалось проверить согласия"));
    if (!error && data === false) redirect("/consent");
  }
  const { data: client } = auth?.claims?.sub ? await supabase.from("clients").select("id").eq("user_id", auth.claims.sub).maybeSingle() : { data: null };
  const [{ data: cases }, { count: unreadCount }, language] = await Promise.all([
    client ? supabase.from("cases").select("id").eq("client_id", client.id).order("updated_at", { ascending: false }).order("id").limit(1) : { data: [] },
    auth?.claims?.sub ? supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_user_id", auth.claims.sub).is("read_at", null) : { count: 0 },
    getClientLanguage(),
  ]);
  const caseId = cases?.[0]?.id;
  const { data: unreadMessages } = caseId ? await supabase.rpc("case_unread_message_count", { p_case_id: caseId }) : { data: null };
  return <ClientShell caseId={caseId} unreadCount={unreadCount ?? 0} unreadMessages={Number(unreadMessages ?? 0)} language={language}>{auth?.claims?.sub && <ClientDataSync userId={auth.claims.sub} />}{children}<MobilePush /></ClientShell>;
}
