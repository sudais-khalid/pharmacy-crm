"use client";
import { useState } from "react";
import { Archive } from "lucide-react";
import { ConfirmDialog, useToast } from "@/components/ui";
import { api } from "@/lib/client";

/**
 * Deletes a medicine from the inventory (medicines.delete). One with sales, purchases or stock history is
 * archived instead: it leaves the stock lists, the counter and the alerts, and its history is kept.
 */
export function DeleteMedicineDialog({ medicine, onClose, onDone }: { medicine: { id: string; name: string }; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try {
      const r = await api<{ deleted: boolean }>(`/api/medicines/${medicine.id}`, { method: "DELETE" });
      toast.success(r.deleted ? `${medicine.name} deleted` : `${medicine.name} removed from the inventory. Its sales and purchase history is kept.`);
      onDone();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <ConfirmDialog open danger loading={busy} title="Delete from inventory?" confirmLabel="Delete" onClose={onClose} onConfirm={remove}
      message={<><p><b>{medicine.name}</b> will be removed from the inventory, the counter and the stock alerts.</p>
        <p className="mt-2 flex items-start gap-2"><Archive className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> If it already appears in sales, purchases or stock history it is archived instead (history is never destroyed) and can be restored from Medicines, Archived.</p></>} />
  );
}
