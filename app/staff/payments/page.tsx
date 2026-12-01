import { ListSearch, ListPagination } from "../../../components/ListControls";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatKzDate, uuidPattern } from "../../../lib/client-case";
import { formatKzt, toKztCents } from "../../../lib/money";
import { requireStaff } from "../../../lib/staff";
import { countLabel, getStaffWorklist, worklistPage, worklistCount } from "../../../lib/staff-worklist";

type PaymentQueueItem = {
  client_id: string;
  client_name: string;
  installment_id: string | null;
  case_id: string | null;
  case_number: string | null;
  due_on: string;
  balance: string;
  installment_count: number;
};

export default async function PaymentsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; period?: string; client?: string }>;
}) {
  const query = await searchParams;
  const period = query.period === "overdue" || query.period === "week" ? query.period : null;
  const page = worklistPage(query.page);
  const { supabase, staff } = await requireStaff(period ? ["admin"] : ["lawyer", "admin"]);

  if (period) {
    const clientId = query.client ?? null;
    if (clientId !== null && (typeof clientId !== "string" || !uuidPattern.test(clientId) || period !== "overdue")) notFound();
    const { data, error } = await supabase.rpc("staff_payment_queue", {
      p_period: period, p_client_id: clientId, p_page: page,
    });
    if (error || !data) throw new Error("Не удалось загрузить список начислений");
    const { items, total_count: count } = data as { items: PaymentQueueItem[]; total_count: number };
    const title = period === "week" ? "Платежи этой недели" : "Просроченные платежи";
    const backHref = clientId ? "/staff/payments?period=overdue" : "/staff/payments";
    return <>
      <div className="staff-page-heading"><div><h1>{title}</h1>
        <p>{period === "week" ? "Непогашенные начисления с понедельника по воскресенье по времени Алматы." : clientId ? "Непогашенные начисления выбранного клиента." : "Непогашенные начисления с истёкшим сроком, сгруппированные по клиентам."}</p>
      </div><Link href={backHref} className="staff-text-link">{clientId ? "Все клиенты с просрочкой" : "Все дела"}</Link></div>
      {items.length ? <div className="staff-work-list">{items.map((item) => <article className="staff-work-card" key={item.installment_id ?? item.client_id}>
        <div className="staff-work-head"><h3>{item.client_name}</h3><strong>{formatKzt(toKztCents(item.balance))}</strong></div>
        {item.installment_id ? <>
          <p>Дело № {item.case_number} · срок {formatKzDate(item.due_on)}</p>
          <Link className="staff-text-link" href={`/staff/cases/${item.case_id}/payments#installment-${item.installment_id}`}>Открыть начисление</Link>
        </> : <>
          <p>{countLabel(item.installment_count, "начисление", "начисления", "начислений")} · первый срок {formatKzDate(item.due_on)}</p>
          <Link className="staff-text-link" href={`/staff/payments?period=overdue&client=${item.client_id}`}>Открыть начисления клиента</Link>
        </>}
      </article>)}</div> : <div className="staff-empty-box"><h3>{count ? "На этой странице нет начислений" : "Нет начислений с остатком"}</h3></div>}
      <ListPagination path="/staff/payments" page={page} count={count} params={{ period, client: clientId }} />
    </>;
  }

  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const result = await getStaffWorklist(supabase, { query: q, page });
  if (result.error) throw new Error("Не удалось загрузить дела");
  return <>
    <div className="staff-page-heading"><div><h1>Оплаты</h1><p>Выберите дело, чтобы открыть договор, график и историю платежей.</p></div></div>
    {staff.role === "admin" && <nav className="staff-case-audit-link" aria-label="Списки начислений">
      <Link href="/staff/payments?period=overdue">Просроченные</Link>{" · "}
      <Link href="/staff/payments?period=week">На этой неделе</Link>
    </nav>}
    <ListSearch action="/staff/payments" query={q} placeholder="Номер дела или имя клиента" resetHref={q ? "/staff/payments" : undefined} />
    <div className="lawyer-table-wrap"><table className="lawyer-table"><thead><tr><th>Дело</th><th>Клиент</th><th>Услуга</th><th>Действие</th></tr></thead><tbody>{result.items.map(item => <tr key={item.case_id}><td data-label="Дело">№ {item.case_number}</td><td data-label="Клиент">{item.client_name}</td><td data-label="Услуга">{item.service_name}</td><td data-label="Действие"><Link href={`/staff/cases/${item.case_id}/payments`}>Договор и оплаты</Link></td></tr>)}</tbody></table>{!result.items.length && <div className="lawyer-empty"><h3>{q ? "Дела не найдены" : "Дел пока нет"}</h3><p>{q ? "Проверьте номер или попробуйте другое имя клиента." : "Договоры и платежи появятся после назначения на дело."}</p></div>}</div>
    <ListPagination path="/staff/payments" page={page} count={worklistCount(result.items)} params={{ q }} />
  </>;
}
