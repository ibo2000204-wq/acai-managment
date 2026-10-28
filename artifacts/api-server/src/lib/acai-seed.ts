import { count } from "drizzle-orm";
import {
  customersTable,
  db,
  invoiceItemsTable,
  invoicesTable,
  productsTable,
  purchasesTable,
  inventoryAdjustmentsTable,
} from "@workspace/db";
import { logger } from "./logger";
import { initialAcaiData, inventoryResetReason } from "./acai-import-policy";

type ImportedItem = {
  productCode: string;
  productName: string;
  unitType: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
};

type ImportedInvoice = {
  number: string;
  date: string;
  customerName: string;
  paymentStatus: string;
  deliveryStatus: string;
  notes: string;
  currency: string;
  total: number;
  cost: number;
  profit: number;
  items: ImportedItem[];
};

type SeedData = {
  products: Array<{
    productCode: string;
    name: string;
    unitType: string;
    cost: number;
    price: number;
    startingStock: number;
    reorderPoint: number;
  }>;
  customers: Array<{ name: string; phone: null; location: null }>;
  invoices: ImportedInvoice[];
  purchases: Array<{
    number: string;
    date: string;
    productCode: string;
    productName: string;
    supplier: string | null;
    quantity: number;
    unitCost: number;
    shippingCost: number;
    totalCost: number;
    status: string;
  }>;
};

const seedData = initialAcaiData as SeedData;

export async function seedAcaiData(): Promise<void> {
  const [{ value: existingProducts }] = await db
    .select({ value: count() })
    .from(productsTable);
  // Initial import only. Never restore intentionally removed business records.
  if (existingProducts > 0) return;
  let importedInvoices = 0;
  let importedPurchases = 0;

  await db.transaction(async (tx) => {
    if (existingProducts === 0) {
      await tx.insert(productsTable).values(seedData.products);
    }

    const currentCustomers = await tx.select().from(customersTable);
    const knownNames = new Set(currentCustomers.map((customer) => customer.name));
    const newCustomers = seedData.customers.filter((customer) => !knownNames.has(customer.name));
    if (newCustomers.length > 0) {
      await tx.insert(customersTable).values(newCustomers);
    }

    const customers = await tx.select().from(customersTable);
    const customerIds = new Map(customers.map((customer) => [customer.name, customer.id]));
    const currentInvoiceNumbers = new Set(
      (await tx.select({ number: invoicesTable.invoiceNumber }).from(invoicesTable)).map((row) => row.number),
    );
    const newInvoices = seedData.invoices.filter((invoice) => !currentInvoiceNumbers.has(invoice.number));
    const invoiceValues = newInvoices.map((invoice) => ({
      invoiceNumber: invoice.number,
      date: invoice.date,
      customerId: customerIds.get(invoice.customerName) ?? null,
      customerName: invoice.customerName,
      paymentStatus: invoice.paymentStatus,
      deliveryStatus: invoice.deliveryStatus,
      notes: invoice.notes,
      currency: invoice.currency,
      total: invoice.total,
      cost: invoice.cost,
      profit: invoice.profit,
    }));

    if (invoiceValues.length > 0) {
      const savedInvoices = await tx
        .insert(invoicesTable)
        .values(invoiceValues)
        .returning({ id: invoicesTable.id, number: invoicesTable.invoiceNumber });
      const invoiceIds = new Map(savedInvoices.map((invoice) => [invoice.number, invoice.id]));
      const items = newInvoices.flatMap((invoice) =>
        invoice.items.map((item) => ({
          invoiceId: invoiceIds.get(invoice.number)!,
          productCode: item.productCode,
          productName: item.productName,
          unitType: item.unitType,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: item.unitCost,
          lineTotal: item.lineTotal,
        })),
      );
      await tx.insert(invoiceItemsTable).values(items);
      const historicalUnits = new Map<string, number>();
      for (const item of items) {
        historicalUnits.set(item.productCode, (historicalUnits.get(item.productCode) ?? 0) + item.quantity);
      }
      const resets = seedData.products
        .filter((product) => historicalUnits.has(product.productCode))
        .map((product) => ({
          productCode: product.productCode,
          productName: product.name,
          quantityChange: historicalUnits.get(product.productCode)!,
          reason: inventoryResetReason,
          date: "2026-10-28",
        }));
      if (resets.length > 0) await tx.insert(inventoryAdjustmentsTable).values(resets);
      importedInvoices = savedInvoices.length;
    }

    const currentPurchaseNumbers = new Set(
      (await tx.select({ number: purchasesTable.purchaseNumber }).from(purchasesTable)).map((row) => row.number),
    );
    const newPurchases = seedData.purchases.filter((purchase) => !currentPurchaseNumbers.has(purchase.number));
    if (newPurchases.length > 0) {
      await tx.insert(purchasesTable).values(
        newPurchases.map((purchase) => ({
        purchaseNumber: purchase.number,
        date: purchase.date,
        productCode: purchase.productCode,
        productName: purchase.productName,
        supplier: purchase.supplier,
        quantity: purchase.quantity,
        unitCost: purchase.unitCost,
        shippingCost: purchase.shippingCost,
        totalCost: purchase.totalCost,
        status: purchase.status,
        })),
      );
      importedPurchases = newPurchases.length;
    }
  });

  if (importedInvoices > 0 || importedPurchases > 0 || existingProducts === 0) {
    logger.info(
      {
        products: existingProducts === 0 ? seedData.products.length : 0,
        customers: seedData.customers.length,
        invoices: importedInvoices,
        purchases: importedPurchases,
      },
      "Imported Açaí workbook data",
    );
  }
}
