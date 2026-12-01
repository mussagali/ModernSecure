import { createClient } from "../../../lib/supabase/server";
import { readBoundedFormData, UploadInputError } from "../../../lib/upload-request";
import { uuidPattern } from "../../../lib/uuid";

export async function POST(request: Request) {
  const origin = process.env.APP_ORIGIN;
  if (!origin || request.headers.get("origin") !== origin) return new Response("Invalid origin", { status: 403 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Authentication required", { status: 401 });

  let form: FormData;
  try { form = await readBoundedFormData(request, 8192); }
  catch (error) { return new Response("Invalid invoice request", { status: error instanceof UploadInputError ? error.status : 400 }); }
  const caseId = form.get("caseId");
  const installmentId = form.get("installmentId");
  const version = form.get("version");
  const amount = form.get("amountMinor");
  const key = form.get("key");
  if (typeof caseId !== "string" || !uuidPattern.test(caseId)
    || typeof installmentId !== "string" || !uuidPattern.test(installmentId)
    || typeof key !== "string" || !uuidPattern.test(key)
    || typeof amount !== "string" || !/^[1-9]\d{0,13}$/.test(amount)
    || typeof version !== "string" || version.length > 40 || Number.isNaN(Date.parse(version))) {
    return new Response("Invalid invoice request", { status: 422 });
  }
  const { data, error } = await supabase.rpc("client_create_bank_invoice", {
    p_case_id: caseId, p_installment_id: installmentId, p_schedule_updated_at: version,
    p_amount_minor: amount, p_key: key,
  });
  if (error?.message === "Not authorized") return new Response("Invoice unavailable", { status: 404 });
  if (error?.message === "Invoice rate limit exceeded") return new Response("Too many invoice requests", { status: 429 });
  if (error || typeof data !== "string" || !uuidPattern.test(data)) {
    const changed = error?.message === "Invoice amount changed" || error?.message === "Invoice key cannot be reused";
    return Response.redirect(new URL(`/account/cases/${caseId}/payments?invoiceError=${changed ? "changed" : "unavailable"}`, origin), 303);
  }
  return Response.redirect(new URL(`/api/bank-invoices/${data}`, origin), 303);
}
