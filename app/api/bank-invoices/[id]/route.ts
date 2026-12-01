import { renderBankInvoice, type BankInvoice } from "../../../../lib/bank-invoice-pdf";
import { createClient } from "../../../../lib/supabase/server";
import { uuidPattern } from "../../../../lib/uuid";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return new Response("Invoice unavailable", { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Authentication required", { status: 401 });
  const { data, error } = await supabase.rpc("bank_invoice_for_download", { p_invoice_id: id });
  if (error) return new Response("Invoice temporarily unavailable", { status: 503 });
  if (!data) return new Response("Invoice unavailable", { status: 404 });

  const invoice = data as BankInvoice;
  const pdf = await renderBankInvoice(invoice);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice-${invoice.number}.pdf"`,
    },
  });
}
