import workbook from "../data/acai-import.json";
import { canonicalCustomerName, customerNameKey } from "./customer-names";

export const salesStartDate = "2026-10-24";

// Preserve workbook row order: earlier August rows contain reversed dates
// that otherwise look like November/December and must not pass this cutoff.
const firstRetainedRow = workbook.invoices.findIndex((invoice) => invoice.date === salesStartDate);
if (firstRetainedRow < 0) throw new Error("The workbook has no October 24 sales starting point.");

const invoices = workbook.invoices.slice(firstRetainedRow)
  .filter((invoice) => invoice.date >= salesStartDate)
  .map((invoice) => ({ ...invoice, customerName: canonicalCustomerName(invoice.customerName) }));

const customerMap = new Map<string, (typeof workbook.customers)[number]>();
for (const customer of workbook.customers) {
  const name = canonicalCustomerName(customer.name);
  const key = customerNameKey(name);
  if (!customerMap.has(key)) customerMap.set(key, { ...customer, name });
}

export const initialAcaiData = {
  ...workbook,
  products: workbook.products.map((product) => ({ ...product, startingStock: 0 })),
  customers: [...customerMap.values()],
  purchases: [],
  invoices,
};

const retainedNumbers = new Set(invoices.map((invoice) => invoice.number));
export const excludedWorkbookInvoiceNumbers = workbook.invoices
  .filter((invoice) => !retainedNumbers.has(invoice.number))
  .map((invoice) => invoice.number);

export const inventoryResetReason =
  "Opening stock reset to zero; retained historical sales are reporting-only before this balance.";
