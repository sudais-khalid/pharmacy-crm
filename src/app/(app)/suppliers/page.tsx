"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBox, PageHeader, Pagination, SearchInput, Select, TableSkeleton, TableWrap } from "@/components/ui";
import { useCan, useMoney } from "@/components/app-context";
import { qs, useApi, useDebounce } from "@/lib/client";
import { DeleteSupplierDialog, SupplierForm, type Supplier } from "@/components/supplier-form";

export default function SuppliersPage() {
  const money = useMoney(); const canManage = useCan("suppliers.manage");
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [status, setStatus] = useState("active"); const dq = useDebounce(q);
  useEffect(() => setPage(1), [dq, status]);
  const { data, error, loading, reload } = useApi<{ items: Supplier[]; total: number; page: number; pageSize: number }>(`/api/suppliers?${qs({ q: dq, page, status: status === "all" ? null : status })}`);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  return (
    <>
      <PageHeader title="Suppliers" subtitle="Who you buy from and what you owe them." actions={canManage && <Button onClick={() => setAdding(true)} data-shortcut="new" aria-keyshortcuts="Alt+N" title="Alt+N"><Plus className="h-4 w-4" /> Add supplier</Button>} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <SearchInput value={q} onChange={setQ} placeholder="Search supplier, contact or phone" className="min-w-[220px] max-w-md flex-1" />
          <Select aria-label="Show suppliers" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44"><option value="active">Active</option><option value="inactive">Deleted (inactive)</option><option value="all">All</option></Select>
        </div>
        {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <TableSkeleton /> : !data?.items.length ? <EmptyState title={status === "active" ? "No suppliers yet" : "No suppliers here"} action={canManage && status === "active" && <Button onClick={() => setAdding(true)}>Add supplier</Button>} /> : (
          <><TableWrap><thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">Supplier</th><th className="th">Contact</th><th className="th">Phone</th><th className="th">Terms</th><th className="th text-right">We owe</th><th className="th">Status</th>{canManage && <th className="th text-right">Delete</th>}</tr></thead>
            <tbody>{data.items.map((s) => (<tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/40">
              <td className="td font-medium"><Link className="text-brand-700 hover:underline dark:text-brand-300" href={`/suppliers/${s.id}`}>{s.name}</Link></td><td className="td">{s.contactPerson ?? "-"}</td><td className="td">{s.phone ?? "-"}</td><td className="td">{s.paymentTerms ?? "-"}</td>
              <td className="td text-right">{Number(s.balance) > 0 ? <Badge tone="amber">{money(s.balance)}</Badge> : money(0)}</td><td className="td">{s.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
              {canManage && <td className="td text-right">{s.active && <Button size="sm" variant="ghost" aria-label={`Delete ${s.name}`} title="Delete supplier" onClick={() => setDeleting(s)}><Trash2 className="h-4 w-4 text-danger" /></Button>}</td>}</tr>))}</tbody></TableWrap>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /></>
        )}
      </Card>
      {adding && <SupplierForm supplier={null} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      {deleting && <DeleteSupplierDialog supplier={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); reload(); }} />}
    </>
  );
}
