import { describe, it, expect, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import { platformDb } from "@/lib/platform-db";
import { base32Decode, codeAt, timeStep } from "@/lib/totp";
import { confirmStaffEnrolment, disableOwnSecondFactor, startStaffEnrolment, SYSTEM_ROLES } from "@/modules/identity";
import { autoOrders, createPurchase, deleteOrDeactivateSupplier, saveCatalogItem, sendOrder } from "@/modules/procurement";
import { deleteOrDeactivateCustomer } from "@/modules/customers";
import { createSale } from "@/modules/sales";
import { createIntake, intakeDraftSchema, postIntake, saveDraft } from "@/modules/stockentry";
import { resetDb, makeUser, makeMedicine, makeBatch, makeSupplier, makeCustomer, ctxOf, inDays, pharmacyId } from "./helpers";

beforeEach(resetDb);

const sale = { discountType: "AMOUNT" as const, discountValue: 0, paymentMethod: "CASH" as const };
const purchase = (supplierId: string, medicineId: string) => ({
  supplierId, purchaseDate: inDays(0), discount: 0, paid: 0, paymentMethod: "CASH" as const,
  items: [{ medicineId, batchNumber: "P1", expiryDate: inDays(300), quantity: 5, bonusQty: 0, purchasePrice: 30, discountPercent: 0, taxAmount: 0, salePrice: 50 }],
});

describe("net rate at the counter", () => {
  it("sells every batch of a line at the typed net rate and keeps each batch's cost", async () => {
    const u = await makeUser("CASHIER");
    const m = await makeMedicine("Augmentin 625mg");
    await makeBatch(m.id, "A", 100, 2, 50, 40);
    await makeBatch(m.id, "B", 200, 5, 55, 42);
    const s = await createSale(ctxOf(u), { ...sale, items: [{ medicineId: m.id, quantity: 4, unitPrice: 45 }] });
    const items = await platformDb.saleItem.findMany({ where: { saleId: s.id }, orderBy: { quantity: "asc" } });
    expect(items.map((i) => [i.quantity, Number(i.unitPrice), Number(i.costPrice)])).toEqual([[2, 45, 40], [2, 45, 42]]);
    expect(Number(s.total)).toBe(180);
    // without a net rate the batch prices apply, as before
    const plain = await createSale(ctxOf(u), { ...sale, items: [{ medicineId: m.id, quantity: 1 }] });
    expect(Number(plain.total)).toBe(55);
  });

  it("is refused for a role without sales.netRate", async () => {
    const u = await makeUser("CASHIER");
    const m = await makeMedicine();
    await makeBatch(m.id, "A", 100, 5);
    const noRate = SYSTEM_ROLES.CASHIER.permissions.filter((p) => p !== "sales.netRate");
    await expect(createSale(ctxOf(u, noRate), { ...sale, items: [{ medicineId: m.id, quantity: 1, unitPrice: 1 }] })).rejects.toThrow(/may not change the rate/);
    await expect(createSale(ctxOf(u, noRate), { ...sale, items: [{ medicineId: m.id, quantity: 1 }] })).resolves.toBeTruthy();
  });
});

describe("deleting suppliers and customers", () => {
  it("deletes an unused supplier with its catalog, and only hides one with bills", async () => {
    const admin = ctxOf(await makeUser("ADMIN"));
    const m = await makeMedicine();
    const unused = await makeSupplier();
    await saveCatalogItem(admin, unused.id, { medicineId: m.id, supplierCode: "1" });
    expect(await deleteOrDeactivateSupplier(admin, unused.id)).toEqual({ deleted: true, deactivated: false });
    expect(await platformDb.supplier.count({ where: { id: unused.id } })).toBe(0);

    const used = await makeSupplier();
    await createPurchase(admin, purchase(used.id, m.id));
    expect(await deleteOrDeactivateSupplier(admin, used.id)).toEqual({ deleted: false, deactivated: true });
    expect(await platformDb.supplier.findUniqueOrThrow({ where: { id: used.id } })).toMatchObject({ active: false });
    expect(await platformDb.purchase.count({ where: { supplierId: used.id } })).toBe(1);
  });

  it("deletes a customer who never bought, and only hides one with invoices", async () => {
    const admin = ctxOf(await makeUser("ADMIN"));
    const m = await makeMedicine();
    await makeBatch(m.id, "A", 100, 5);
    const fresh = await makeCustomer();
    expect(await deleteOrDeactivateCustomer(admin, fresh.id)).toEqual({ deleted: true, deactivated: false });
    const buyer = await makeCustomer();
    await createSale(admin, { ...sale, customerId: buyer.id, items: [{ medicineId: m.id, quantity: 1 }] });
    expect(await deleteOrDeactivateCustomer(admin, buyer.id)).toEqual({ deleted: false, deactivated: true });
    expect(await platformDb.sale.count({ where: { customerId: buyer.id } })).toBe(1);
  });
});

describe("automatic supply orders", () => {
  it("makes one draft per supplier when stock falls to the minimum, adds to it, never twice, and clears the notice when sent", async () => {
    const owner = await makeUser("ADMIN");
    const c = ctxOf(owner);
    const s = await makeSupplier();
    const a = await makeMedicine("Panadol", { minStock: 10 });
    const b = await makeMedicine("Brufen", { minStock: 4 });
    await makeBatch(a.id, "A1", 300, 12);
    await makeBatch(b.id, "B1", 300, 4);
    // above the minimum: nothing yet
    const first = await saveCatalogItem(c, s.id, { medicineId: a.id, autoOrder: true, orderQty: 50 });
    expect(first.autoOrders).toEqual([]);
    await createSale(c, { ...sale, items: [{ medicineId: a.id, quantity: 3 }] });
    await autoOrders(pharmacyId, [a.id]);
    const order = await platformDb.purchaseOrder.findFirstOrThrow({ where: { supplierId: s.id }, include: { items: true } });
    expect(order).toMatchObject({ status: "DRAFT", source: "AUTO", createdById: owner.id });
    expect(order.items.map((i) => [i.medicineId, i.orderedQty])).toEqual([[a.id, 50]]);
    // on order now: another run adds nothing
    await autoOrders(pharmacyId);
    expect(await platformDb.purchaseOrderItem.count()).toBe(1);
    // already at its minimum when switched on: ordered at once, on the same draft, up to twice the minimum
    const second = await saveCatalogItem(c, s.id, { medicineId: b.id, autoOrder: true });
    expect(second.autoOrders.map((o) => o.number)).toEqual([order.number]);
    const lines = await platformDb.purchaseOrderItem.findMany({ where: { orderId: order.id }, orderBy: { orderedQty: "asc" } });
    expect(lines.map((i) => [i.medicineId, i.orderedQty])).toEqual([[b.id, 4], [a.id, 50]]);
    expect(await platformDb.notification.count({ where: { dedupeKey: `auto-order:${order.id}`, resolvedAt: null } })).toBe(1);
    await sendOrder(c, order.id);
    expect(await platformDb.notification.count({ where: { dedupeKey: `auto-order:${order.id}`, resolvedAt: null } })).toBe(0);
  });

  it("leaves medicines without the setting, and inactive suppliers, alone", async () => {
    const c = ctxOf(await makeUser("ADMIN"));
    const s = await makeSupplier();
    const m = await makeMedicine("Panadol", { minStock: 10 });
    await makeBatch(m.id, "A1", 300, 2);
    await saveCatalogItem(c, s.id, { medicineId: m.id, preferred: true });
    await autoOrders(pharmacyId);
    expect(await platformDb.purchaseOrder.count()).toBe(0);
    await saveCatalogItem(c, s.id, { medicineId: m.id, autoOrder: true, orderQty: 5 }).then(() => platformDb.purchaseOrder.deleteMany());
    await platformDb.supplier.update({ where: { id: s.id }, data: { active: false } });
    await autoOrders(pharmacyId);
    expect(await platformDb.purchaseOrder.count()).toBe(0);
  });
});

describe("minimum stock in stock entry", () => {
  it("posting saves the minimum typed on a line to the medicine", async () => {
    const c = ctxOf(await makeUser("PHARMACIST"));
    const m = await makeMedicine("Panadol", { minStock: 10 });
    const intake = await createIntake(c, { kind: "STOCK_LIST", source: "MANUAL" });
    await saveDraft(c, intake.id, intakeDraftSchema.parse({ lines: [{ medicineId: m.id, batchNumber: "S1", expiryDate: inDays(300), quantity: 20, rate: 30, salePrice: 50, minStock: 25 }] }));
    await postIntake(c, intake.id);
    expect((await platformDb.medicine.findUniqueOrThrow({ where: { id: m.id } })).minStock).toBe(25);
  });
});

describe("turning two-factor sign-in off", () => {
  it("works with the password when the phone is not at hand, and refuses a wrong one", async () => {
    const u = await makeUser("ADMIN");
    await platformDb.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash("Correct horse 42", 4) } });
    const { secret } = await startStaffEnrolment(u.id);
    await confirmStaffEnrolment(u.id, codeAt(base32Decode(secret.replace(/\s/g, "")), timeStep()));
    await expect(disableOwnSecondFactor(u.id, { password: "wrong" })).rejects.toThrow(/password is not correct/);
    await disableOwnSecondFactor(u.id, { password: "Correct horse 42" });
    expect((await platformDb.user.findUniqueOrThrow({ where: { id: u.id } })).totpEnabledAt).toBeNull();
  });
});
