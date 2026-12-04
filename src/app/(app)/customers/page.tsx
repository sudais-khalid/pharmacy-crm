"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBox, PageHeader, Pagination, SearchInput, Select, TableSkeleton, TableWrap, useToast } from "@/components/ui";
import { useCan, useMoney } from "@/components/app-context";
import { api, qs, useApi, useDebounce } from "@/lib/client";
import { CustomerForm, type Customer } from "@/components/customer-form";

export default function CustomersPage() {
  const money = useMoney(); const canManage = useCan("customers.manage");
  const toast = useToast();
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [status, setStatus] = useState("active"); const dq = useDebounce(q);
  useEffect(() => setPage(1), [dq, status]);
  const { data, error, loading, reload } = useApi<{ items: Customer[]; total: number; page: number; pageSize: number }>(`/api/customers?${qs({ q: dq, page, status: status === "all" ? null : status })}`);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [busy, setBusy] = useState(false);
  async function remove(c: Customer) {
    setBusy(true);
    try {
      const r = await api<{ deleted: boolean }>(`/api/customers/${c.id}`, { method: "DELETE" });
      toast.success(r.deleted ? `${c.name} deleted` : `${c.name} removed from the lists. Their invoices and account are kept.`);
      setDeleting(null); reload();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Customers" subtitle="Customer records and credit (udhaar) accounts." actions={canManage && <Button onClick={() => setAdding(true)} data-shortcut="new" aria-keyshortcuts="Alt+N" title="Alt+N"><Plus className="h-4 w-4" /> Add customer</Button>} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, phone or email" className="min-w-[220px] max-w-md flex-1" />
          <Select aria-label="Show customers" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44"><option value="active">Active</option><option value="inactive">Deleted (inactive)</option><option value="all">All</option></Select>
        </div>
        {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <TableSkeleton /> : !data?.items.length ? <EmptyState title={status === "active" ? "No customers yet" : "No customers here"} action={canManage && status === "active" && <Button onClick={() => setAdding(true)}>Add customer</Button>} /> : (
          <><TableWrap><thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">Name</th><th className="th">Phone</th><th className="th text-right">Credit limit</th><th className="th text-right">Balance owed</th><th className="th">Status</th>{canManage && <th className="th text-right">Delete</th>}</tr></thead>
            <tbody>{data.items.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/40">
                <td className="td font-medium"><Link className="text-brand-700 hover:underline dark:text-brand-300" href={`/customers/${c.id}`}>{c.name}</Link></td><td className="td">{c.phone ?? "-"}</td><td className="td text-right">{money(c.creditLimit)}</td>
                <td className="td text-right">{Number(c.balance) > 0 ? <Badge tone="amber">{money(c.balance)}</Badge> : money(0)}</td><td className="td">{c.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                {canManage && <td className="td text-right">{c.active && <Button size="sm" variant="ghost" aria-label={`Delete ${c.name}`} title="Delete customer" onClick={() => setDeleting(c)}><Trash2 className="h-4 w-4 text-danger" /></Button>}</td>}</tr>))}</tbody></TableWrap>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /></>
        )}
      </Card>
      {deleting && <ConfirmDialog open danger loading={busy} title="Delete customer?" confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
        message={<><p><b>{deleting.name}</b> will be removed from the customer lists and the counter.</p>
          {Number(deleting.balance ?? 0) > 0 && <p className="mt-2 font-medium text-danger">This customer still owes {money(deleting.balance)}.</p>}
          <p className="mt-2">If they already bought or paid, their invoices and account are kept for the reports and they can be brought back later (show Deleted, open, Edit, tick Active).</p></>} />}
      {adding && <CustomerForm customer={null} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}
