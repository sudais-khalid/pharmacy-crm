import { Prisma } from "@prisma/client";
import { route } from "@/lib/api";
import { todayStr, dateOnly } from "@/lib/dates";

export const GET = route("pos.use", async ({ req, db }) => {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const where: Prisma.MedicineWhereInput = { active: true };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { genericName: { contains: q, mode: "insensitive" } },
      { barcode: q },
      { sku: { equals: q, mode: "insensitive" } },
    ];
  }
  let meds = await db.medicine.findMany({ where, orderBy: { name: "asc" }, take: 15 });
  // exact barcode match first so a scanner hit is always the top result
  meds = [...meds.filter((m) => m.barcode === q), ...meds.filter((m) => m.barcode !== q)];
  const ids = meds.map((m) => m.id);
  const batches = await db.batch.findMany({
    where: { medicineId: { in: ids }, quantity: { gt: 0 }, expiryDate: { gte: dateOnly(todayStr()) }, setAsideAt: null },
    orderBy: [{ expiryDate: "asc" }, { createdAt: "asc" }],
  });
  const next = ids.map((id) => batches.find((b) => b.medicineId === id)?.id).filter((x): x is string => !!x);
  // the supplier shown with each medicine: who sold us the batch sold next, else the latest purchase, else the preferred supplier
  const suppliers = ids.length
    ? await db.$queryRaw<{ medicineId: string; name: string }[]>`
      SELECT DISTINCT ON ("medicineId") "medicineId", name FROM (
        SELECT pi."medicineId", s.name, CASE WHEN pi."batchId" = ANY(${next}::text[]) THEN 0 ELSE 1 END AS rank, p."createdAt" AS at
        FROM "PurchaseItem" pi JOIN "Purchase" p ON p.id = pi."purchaseId" JOIN "Supplier" s ON s.id = p."supplierId"
        WHERE pi."medicineId" = ANY(${ids}::text[])
        UNION ALL
        SELECT sp."medicineId", s.name, 2, sp."updatedAt" FROM "SupplierProduct" sp JOIN "Supplier" s ON s.id = sp."supplierId"
        WHERE sp.preferred AND sp."medicineId" = ANY(${ids}::text[])
      ) x ORDER BY "medicineId", rank, at DESC`
    : [];
  const supplierOf = new Map(suppliers.map((s) => [s.medicineId, s.name]));
  return meds.map((m) => {
    const bs = batches.filter((b) => b.medicineId === m.id);
    return {
      id: m.id, name: m.name, genericName: m.genericName, barcode: m.barcode, unit: m.unit, prescriptionRequired: m.prescriptionRequired,
      stock: bs.reduce((s, b) => s + b.quantity, 0),
      price: bs[0]?.salePrice ?? m.salePrice,
      // cost of the batch sold next; the route wrapper removes it for people without cost.view
      purchasePrice: bs[0]?.purchasePrice ?? m.purchasePrice,
      supplierName: supplierOf.get(m.id) ?? null,
      nextExpiry: bs[0]?.expiryDate ?? null,
      nextBatch: bs[0]?.batchNumber ?? null,
      exactBarcode: !!q && m.barcode === q,
    };
  });
});

export const dynamic = "force-dynamic";
