"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PackageX } from "lucide-react";
import { useCan } from "./app-context";
import { Badge, cn } from "./ui";
import { qs, useApi } from "@/lib/client";

/** The top bar button to the Low stock list, with how many medicines are at or below their minimum. */
export function LowStockLink({ className }: { className?: string }) {
  const seesStock = useCan("inventory.view");
  const seesMedicines = useCan("medicines.view");
  const can = seesStock && seesMedicines; // the list and the count come from these two
  const pathname = usePathname(); // counted again on every screen change
  const { data } = useApi<{ total: number }>(can ? `/api/medicines?${qs({ stock: "low", pageSize: 1, at: pathname })}` : null);
  if (!can) return null;
  const n = data?.total ?? 0;
  return (
    <Link href="/inventory?tab=low" title="Medicines at or below their minimum stock"
      className={cn("inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium", n > 0 ? "bg-warning/10 text-warning hover:bg-warning/20" : "text-fg-muted hover:bg-muted", className)}>
      <PackageX className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Low stock</span>
      {data && <Badge tone={n > 0 ? "amber" : undefined}>{n}</Badge>}
    </Link>
  );
}
