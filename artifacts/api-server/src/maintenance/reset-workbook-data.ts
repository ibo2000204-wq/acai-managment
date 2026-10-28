import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "@workspace/db";
import { logger } from "../lib/logger";
import { canonicalCustomerName, customerNameKey } from "../lib/customer-names";
import {
  excludedWorkbookInvoiceNumbers,
  initialAcaiData,
  inventoryResetReason,
  salesStartDate,
} from "../lib/acai-import-policy";

type CustomerRow = { id: number; name: string; phone: string | null; location: string | null };
const tables = [
  "acai_products", "acai_customers", "acai_invoices",
  "acai_invoice_items", "acai_purchases", "acai_inventory_adjustments",
] as const;

async function resetWorkbookData(): Promise<void> {
  if (!process.argv.includes("--apply")) throw new Error("Explicit --apply is required.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`LOCK TABLE ${tables.join(", ")} IN EXCLUSIVE MODE`);
    const snapshot: Record<string, unknown[]> = {};
    for (const table of tables) {
      // Identifiers come only from the fixed table allowlist above.
      snapshot[table] = (await client.query(`SELECT * FROM ${table} ORDER BY id`)).rows;
    }
    const expectedNumbers = new Set([
      ...excludedWorkbookInvoiceNumbers, ...initialAcaiData.invoices.map((invoice) => invoice.number),
    ]);
    const existingInvoices = snapshot.acai_invoices as Array<{ invoice_number: string }>;
    if (existingInvoices.length !== expectedNumbers.size ||
        existingInvoices.some((invoice) => !expectedNumbers.has(invoice.invoice_number))) {
      throw new Error("Invoice history changed since the reset was scoped. Refusing to reset newer data.");
    }
    const backupDirectory = fileURLToPath(new URL("../../../../.local/backups/", import.meta.url));
    await mkdir(backupDirectory, { recursive: true });
    const backupPath = `${backupDirectory}acai-before-reset-${Date.now()}.json`;
    await writeFile(backupPath, JSON.stringify(snapshot, null, 2), { mode: 0o600 });

    const removedInvoices = await client.query(
      "DELETE FROM acai_invoices WHERE date < $1::date OR invoice_number = ANY($2::text[])",
      [salesStartDate, excludedWorkbookInvoiceNumbers],
    );
    const removedPurchases = await client.query("DELETE FROM acai_purchases");
    await client.query("DELETE FROM acai_inventory_adjustments");
    await client.query("UPDATE acai_products SET starting_stock = 0");

    const groups = new Map<string, CustomerRow[]>();
    for (const customer of snapshot.acai_customers as CustomerRow[]) {
      const key = customerNameKey(canonicalCustomerName(customer.name));
      groups.set(key, [...(groups.get(key) ?? []), customer]);
    }
    let mergedCustomers = 0;
    for (const customers of groups.values()) {
      const canonicalName = canonicalCustomerName(customers[0].name);
      const target = customers.find((customer) => customer.name === canonicalName) ?? customers[0];
      const phone = target.phone || customers.find((customer) => customer.phone)?.phone || null;
      const location = target.location || customers.find((customer) => customer.location)?.location || null;
      await client.query(
        "UPDATE acai_invoices SET customer_id = $1, customer_name = $2 WHERE customer_id = ANY($3::int[])",
        [target.id, canonicalName, customers.map((customer) => customer.id)],
      );
      await client.query(
        "UPDATE acai_customers SET name = $1, phone = $2, location = $3 WHERE id = $4",
        [canonicalName, phone, location, target.id],
      );
      const duplicateIds = customers.filter((customer) => customer.id !== target.id).map((customer) => customer.id);
      if (duplicateIds.length > 0) {
        await client.query("DELETE FROM acai_customers WHERE id = ANY($1::int[])", [duplicateIds]);
        mergedCustomers += duplicateIds.length;
      }
    }

    // Offset only the retained historical sales. New purchases/invoices then
    // change stock normally from the requested zero-on-hand balance.
    await client.query(
      `INSERT INTO acai_inventory_adjustments
         (product_code, product_name, quantity_change, reason, date)
       SELECT p.product_code, p.name, sum(i.quantity), $1, $2::date
       FROM acai_products p JOIN acai_invoice_items i ON i.product_code = p.product_code
       GROUP BY p.id HAVING sum(i.quantity) <> 0`,
      [inventoryResetReason, "2026-10-28"],
    );
    const stock = await client.query(
      `SELECT p.product_code,
         p.starting_stock
         + COALESCE((SELECT sum(quantity) FROM acai_purchases WHERE product_code=p.product_code AND status='Received'),0)
         - COALESCE((SELECT sum(quantity) FROM acai_invoice_items WHERE product_code=p.product_code),0)
         + COALESCE((SELECT sum(quantity_change) FROM acai_inventory_adjustments WHERE product_code=p.product_code),0) AS stock
       FROM acai_products p`,
    );
    if (stock.rows.some((row: { stock: string }) => Number(row.stock) !== 0)) {
      throw new Error("Stock reset invariant failed; rolling back.");
    }
    const result = await client.query(
      `SELECT count(*) AS invoices, min(date) AS earliest_sale, max(date) AS latest_sale,
         sum(total) AS revenue, sum(profit) AS gross_profit,
         (SELECT count(*) FROM acai_customers) AS customers,
         (SELECT count(*) FROM acai_purchases) AS purchases
       FROM acai_invoices`,
    );
    await client.query("COMMIT");
    logger.info({
      result: result.rows[0], stock: stock.rows, mergedCustomers,
      removedInvoices: removedInvoices.rowCount, removedPurchases: removedPurchases.rowCount,
      backupPath,
    }, "Workbook reset completed");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

void resetWorkbookData().catch((err: unknown) => {
  logger.error({ err }, "Workbook reset failed; no partial changes were kept");
  process.exitCode = 1;
}).finally(() => pool.end());
