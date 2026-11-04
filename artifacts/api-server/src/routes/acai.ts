import { count, desc, eq, ilike, or, sql, sum } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { canonicalCustomerName, customerNameKey } from "../lib/customer-names";
import { buildPendingPayments } from "../lib/pending-payments";
import { invoiceWithDelivery, reviseInvoiceDelivery } from "../lib/invoice-delivery";
import { BatchInputError, validateBatchAllocations } from "../lib/purchase-batches";
import {
  db,
  customersTable,
  inventoryAdjustmentsTable,
  invoiceItemsTable,
  invoicesTable,
  productsTable,
  purchasesTable,
} from "@workspace/db";
import {
  AdjustInventoryBody,
  AdjustInventoryResponse,
  CreateCustomerBody,
  CreateCustomerResponse,
  CreateInvoiceBody,
  CreateInvoiceResponse,
  CreateProductBody,
  CreateProductResponse,
  CreatePurchaseBody,
  CreatePurchaseResponse,
  DeleteInvoiceParams,
  GetCustomersResponse,
  GetDashboardResponse,
  GetInvoiceParams,
  GetInvoiceResponse,
  GetInvoicesQueryParams,
  GetInvoicesResponse,
  GetProductsResponse,
  GetPurchasesResponse,
  UpdateInvoiceBody,
  UpdateInvoiceParams,
  UpdateInvoiceResponse,
  UpdateProductBody,
  UpdateProductParams,
  UpdateProductResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
class InvoiceInputError extends Error {}
const rounded = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;

function validInvoiceDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number(value.slice(0, 4)) > 0 && !Number.isNaN(date.getTime())
    && date.toISOString().slice(0, 10) === value;
}

type InvoiceRow = typeof invoicesTable.$inferSelect;
type InvoiceItemRow = typeof invoiceItemsTable.$inferSelect;

function todayInOman(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Muscat",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function getProductsWithStock() {
  const [productRows, purchaseTotals, soldTotals, adjustmentTotals] = await Promise.all([
    db.select().from(productsTable).orderBy(productsTable.productCode),
    db
      .select({ productCode: purchasesTable.productCode, quantity: sum(purchasesTable.quantity) })
      .from(purchasesTable)
      .where(eq(purchasesTable.status, "Received"))
      .groupBy(purchasesTable.productCode),
    db
      .select({ productCode: invoiceItemsTable.productCode, quantity: sum(invoiceItemsTable.quantity) })
      .from(invoiceItemsTable)
      .innerJoin(invoicesTable, eq(invoiceItemsTable.invoiceId, invoicesTable.id))
      .where(eq(invoicesTable.affectsStock, true))
      .groupBy(invoiceItemsTable.productCode),
    db
      .select({
        productCode: inventoryAdjustmentsTable.productCode,
        quantity: sum(inventoryAdjustmentsTable.quantityChange),
      })
      .from(inventoryAdjustmentsTable)
      .groupBy(inventoryAdjustmentsTable.productCode),
  ]);
  const purchased = new Map(purchaseTotals.map((row) => [row.productCode, Number(row.quantity ?? 0)]));
  const sold = new Map(soldTotals.map((row) => [row.productCode, Number(row.quantity ?? 0)]));
  const adjusted = new Map(adjustmentTotals.map((row) => [row.productCode, Number(row.quantity ?? 0)]));

  return productRows.map((product) => ({
    id: product.id,
    productId: product.productCode,
    name: product.name,
    unitType: product.unitType,
    cost: product.cost,
    price: product.price,
    stock:
      product.startingStock +
      (purchased.get(product.productCode) ?? 0) -
      (sold.get(product.productCode) ?? 0) +
      (adjusted.get(product.productCode) ?? 0),
    reorderPoint: product.reorderPoint,
    active: product.active,
  }));
}

function mapInvoice(invoice: InvoiceRow, items: InvoiceItemRow[]) {
  return {
    id: invoice.id,
    number: invoice.invoiceNumber,
    date: invoice.date,
    customerName: invoice.customerName,
    customerPhone: invoice.customerPhone,
    customerLocation: invoice.customerLocation,
    paymentStatus: invoice.paymentStatus as "Paid" | "Unpaid" | "Overdue",
    paymentMethod: invoice.paymentMethod as "Cash" | "Bank Transfer" | null,
    deliveryStatus: invoice.deliveryStatus as "Pending" | "Out for Delivery" | "Delivered",
    notes: invoice.notes,
    currency: invoice.currency,
    total: invoice.total,
    cost: invoice.cost,
    profit: invoice.profit,
    affectsStock: invoice.affectsStock,
    deliveryFee: invoice.deliveryFee,
    chargeDelivery: invoice.chargeDelivery,
    items: items.map((item) => ({
      id: item.id,
      productId: item.productCode,
      productName: item.productName,
      unitType: item.unitType,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unitCost: item.unitCost,
      lineTotal: item.lineTotal,
      purchaseId: item.purchaseId,
    })),
  };
}

async function getInvoicesWithItems(invoiceRows?: InvoiceRow[]) {
  const rows = invoiceRows ?? (await db.select().from(invoicesTable).orderBy(desc(invoicesTable.date), desc(invoicesTable.id)));
  if (rows.length === 0) return [];
  const itemRows = await db.select().from(invoiceItemsTable);
  const grouped = new Map<number, InvoiceItemRow[]>();
  for (const item of itemRows) {
    const existing = grouped.get(item.invoiceId) ?? [];
    existing.push(item);
    grouped.set(item.invoiceId, existing);
  }
  return rows.map((invoice) => mapInvoice(invoice, grouped.get(invoice.id) ?? []));
}

function batchSales(purchase: typeof purchasesTable.$inferSelect, invoices: Awaited<ReturnType<typeof getInvoicesWithItems>>) {
  const sales = invoices.flatMap((invoice) => {
    const quantity = rounded(invoice.items.filter((line) => line.purchaseId === purchase.id)
      .reduce((sum, line) => sum + line.quantity, 0));
    return quantity > 0 ? [{
      invoiceId: invoice.id, number: invoice.number, date: invoice.date,
      customerName: invoice.customerName, quantity,
    }] : [];
  });
  const soldQuantity = rounded(sales.reduce((sum, sale) => sum + sale.quantity, 0));
  return { sales, soldQuantity, remainingQuantity: rounded(purchase.quantity - soldQuantity) };
}

function errorResponse(res: Parameters<Parameters<IRouter["get"]>[1]>[1], message: string, status = 400) {
  res.status(status).json({ error: message });
}

router.get("/dashboard", async (_req, res): Promise<void> => {
  const [invoiceRows, productRows] = await Promise.all([
    db.select().from(invoicesTable).orderBy(desc(invoicesTable.date), desc(invoicesTable.id)),
    getProductsWithStock(),
  ]);
  const invoices = await getInvoicesWithItems(invoiceRows);
  const revenue = invoiceRows.reduce((total, invoice) => total + invoice.total, 0);
  const grossProfit = invoiceRows.reduce((total, invoice) => total + invoice.profit, 0);
  const paidRevenue = invoiceRows
    .filter((invoice) => invoice.paymentStatus === "Paid")
    .reduce((total, invoice) => total + invoice.total, 0);
  const unpaidTotal = invoiceRows
    .filter((invoice) => invoice.paymentStatus !== "Paid")
    .reduce((total, invoice) => total + invoice.total, 0);
  const unitsSold = invoiceRows.length
    ? (await db.select({ quantity: sum(invoiceItemsTable.quantity) }).from(invoiceItemsTable))[0]?.quantity
    : 0;
  const now = new Date();
  const monthKeys = [...new Set([todayInOman().slice(0, 7), ...invoiceRows.map((row) => row.date.slice(0, 7))])].sort();
  const monthly = monthKeys.map((key) => {
    const date = new Date(`${key}-01T00:00:00Z`);
    const monthInvoices = invoiceRows.filter((invoice) => invoice.date.slice(0, 7) === key);
    return {
      month: new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(date),
      revenue: rounded(monthInvoices.reduce((total, invoice) => total + invoice.total, 0)),
      profit: rounded(monthInvoices.reduce((total, invoice) => total + invoice.profit, 0)),
    };
  });
  const response = {
    ...buildPendingPayments(invoiceRows, now),
    revenue,
    grossProfit,
    paidRevenue,
    unpaidTotal,
    unitsSold: Number(unitsSold ?? 0),
    lowStockCount: productRows.filter((product) => product.stock <= product.reorderPoint).length,
    productCount: productRows.filter((product) => product.active).length,
    invoiceCount: invoiceRows.length,
    monthly,
    recentInvoices: invoices.slice(0, 8),
  };
  res.json(GetDashboardResponse.parse(response));
});

router.get("/products", async (_req, res): Promise<void> => {
  res.json(GetProductsResponse.parse(await getProductsWithStock()));
});

router.post("/products", async (req, res): Promise<void> => {
  const parsed = CreateProductBody.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  const [existing] = await db.select().from(productsTable).where(eq(productsTable.productCode, parsed.data.productId));
  if (existing) {
    errorResponse(res, "That product ID is already in use.");
    return;
  }
  const [product] = await db
    .insert(productsTable)
    .values({
      productCode: parsed.data.productId,
      name: parsed.data.name,
      unitType: parsed.data.unitType,
      cost: parsed.data.cost,
      price: parsed.data.price,
      startingStock: parsed.data.stock,
      reorderPoint: parsed.data.reorderPoint,
    })
    .returning();
  const stock = {
    id: product.id,
    productId: product.productCode,
    name: product.name,
    unitType: product.unitType,
    cost: product.cost,
    price: product.price,
    stock: product.startingStock,
    reorderPoint: product.reorderPoint,
    active: product.active,
  };
  res.status(201).json(CreateProductResponse.parse(stock));
});

router.patch("/products/:id", async (req, res): Promise<void> => {
  const params = UpdateProductParams.safeParse(req.params);
  const parsed = UpdateProductBody.safeParse(req.body);
  if (!params.success) {
    errorResponse(res, params.error.message);
    return;
  }
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  const [updated] = await db
    .update(productsTable)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.unitType !== undefined ? { unitType: parsed.data.unitType } : {}),
      ...(parsed.data.cost !== undefined ? { cost: parsed.data.cost } : {}),
      ...(parsed.data.price !== undefined ? { price: parsed.data.price } : {}),
      ...(parsed.data.reorderPoint !== undefined ? { reorderPoint: parsed.data.reorderPoint } : {}),
      ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
    })
    .where(eq(productsTable.id, params.data.id))
    .returning();
  if (!updated) {
    errorResponse(res, "Product not found.", 404);
    return;
  }
  const [product] = (await getProductsWithStock()).filter((row) => row.id === updated.id);
  res.json(UpdateProductResponse.parse(product));
});

router.get("/customers", async (_req, res): Promise<void> => {
  const [customers, invoices] = await Promise.all([
    db.select().from(customersTable).orderBy(customersTable.name),
    db.select().from(invoicesTable),
  ]);
  const invoiceMetrics = new Map<number, { invoiceCount: number; totalSpent: number }>();
  for (const invoice of invoices) {
    if (invoice.customerId === null) continue;
    const previous = invoiceMetrics.get(invoice.customerId) ?? { invoiceCount: 0, totalSpent: 0 };
    previous.invoiceCount += 1;
    previous.totalSpent += invoice.total;
    invoiceMetrics.set(invoice.customerId, previous);
  }
  res.json(
    GetCustomersResponse.parse(
      customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        location: customer.location,
        invoiceCount: invoiceMetrics.get(customer.id)?.invoiceCount ?? 0,
        totalSpent: invoiceMetrics.get(customer.id)?.totalSpent ?? 0,
      })),
    ),
  );
});

router.post("/customers", async (req, res): Promise<void> => {
  const parsed = CreateCustomerBody.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  const normalizedName = canonicalCustomerName(parsed.data.name);
  const existingCustomers = await db.select().from(customersTable);
  const match = existingCustomers.find(
    (customer) => customerNameKey(customer.name) === customerNameKey(normalizedName),
  );
  if (match) {
    errorResponse(res, "A customer with that name already exists.");
    return;
  }
  const [customer] = await db
    .insert(customersTable)
    .values({
      name: normalizedName,
      phone: parsed.data.phone ?? null,
      location: parsed.data.location ?? null,
    })
    .returning();
  res.status(201).json(
    CreateCustomerResponse.parse({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      location: customer.location,
      invoiceCount: 0,
      totalSpent: 0,
    }),
  );
});

router.get("/invoices", async (req, res): Promise<void> => {
  const parsed = GetInvoicesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  let rows = await db.select().from(invoicesTable).orderBy(desc(invoicesTable.date), desc(invoicesTable.id));
  const search = parsed.data.search?.trim().toLocaleLowerCase();
  if (search) {
    const matching = await db
      .select({ id: invoicesTable.id })
      .from(invoicesTable)
      .where(
        or(
          ilike(invoicesTable.invoiceNumber, `%${search}%`),
          ilike(invoicesTable.customerName, `%${search}%`),
        ),
      );
    const ids = new Set(matching.map((row) => row.id));
    rows = rows.filter((row) => ids.has(row.id));
  }
  if (parsed.data.status && parsed.data.status !== "all") {
    rows = rows.filter((row) => row.paymentStatus.toLocaleLowerCase() === parsed.data.status);
  }
  res.json(GetInvoicesResponse.parse(await getInvoicesWithItems(rows)));
});

router.post("/invoices", async (req, res): Promise<void> => {
  const parsed = CreateInvoiceBody.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  if (parsed.data.date !== undefined && !validInvoiceDate(parsed.data.date)) {
    errorResponse(res, "Enter a valid invoice date (YYYY-MM-DD).");
    return;
  }
  try {
  const invoice = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(701562)`);
    const batches = await tx.select().from(purchasesTable);
    const allocated = await tx.select().from(invoiceItemsTable);
    validateBatchAllocations(batches, allocated, parsed.data.items.map((line) => ({ ...line, productCode: line.productId })));
    const allProducts = await tx.select().from(productsTable);
    const productMap = new Map(allProducts.map((product) => [product.productCode, product]));
    const lineItems = parsed.data.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product || !product.active) throw new BatchInputError(`Product ${item.productId} is unavailable.`);
      const batch = batches.find((row) => row.id === item.purchaseId);
      const unitPrice = item.unitPrice ?? product.price;
      return {
        productCode: product.productCode,
        productName: product.name,
        unitType: product.unitType,
        quantity: item.quantity,
        unitPrice,
        unitCost: batch ? rounded(batch.totalCost / batch.quantity) : product.cost,
        purchaseId: item.purchaseId ?? null,
        lineTotal: rounded(item.quantity * unitPrice),
      };
    });
    const customerName = canonicalCustomerName(parsed.data.customerName);
    const knownCustomers = await tx.select().from(customersTable);
    const customer = knownCustomers.find(
      (row) => customerNameKey(row.name) === customerNameKey(customerName),
    );
    let customerId = customer?.id ?? null;
    if (!customer) {
      const [createdCustomer] = await tx
        .insert(customersTable)
        .values({
          name: customerName,
          phone: parsed.data.customerPhone ?? null,
          location: parsed.data.customerLocation ?? null,
        })
        .returning();
      customerId = createdCustomer.id;
    } else if (parsed.data.customerPhone || parsed.data.customerLocation) {
      await tx
        .update(customersTable)
        .set({
          phone: parsed.data.customerPhone || customer.phone,
          location: parsed.data.customerLocation || customer.location,
        })
        .where(eq(customersTable.id, customer.id));
    }
    await tx.execute(sql`SELECT pg_advisory_xact_lock(701561)`);
    const sequenceResult = await tx.execute(sql`SELECT nextval('acai_invoice_number_seq') AS value`);
    const sequence = Number(sequenceResult.rows[0].value);
    const existingNumbers = await tx.select({ number: invoicesTable.invoiceNumber }).from(invoicesTable);
    const maxSequence = existingNumbers.reduce((max, row) => {
      const match = row.number.match(/^INV-(\d+)$/i);
      return Math.max(max, match ? Number(match[1]) : 0);
    }, 0);
    const nextNumber = Math.max(sequence, maxSequence + 1);
    if (nextNumber !== sequence) {
      await tx.execute(sql`SELECT setval('acai_invoice_number_seq', ${nextNumber}, true)`);
    }
    const total = lineItems.reduce((sumValue, item) => sumValue + item.lineTotal, 0);
    const cost = lineItems.reduce((sumValue, item) => sumValue + item.quantity * item.unitCost, 0);
    const [created] = await tx
      .insert(invoicesTable)
      .values({
        invoiceNumber: `INV-${String(nextNumber).padStart(3, "0")}`,
        date: parsed.data.date ?? todayInOman(),
        customerId,
        customerName,
        customerPhone: parsed.data.customerPhone ?? customer?.phone ?? null,
        customerLocation: parsed.data.customerLocation ?? customer?.location ?? null,
        paymentStatus: parsed.data.paymentStatus,
        paymentMethod: parsed.data.paymentStatus === "Paid" ? parsed.data.paymentMethod ?? null : null,
        deliveryStatus: parsed.data.deliveryStatus,
        notes: parsed.data.notes ?? "",
        currency: "OMR",
        ...invoiceWithDelivery(total, cost, parsed.data.deliveryFee ?? 0, parsed.data.chargeDelivery ?? false),
      })
      .returning();
    const savedItems = await tx
      .insert(invoiceItemsTable)
      .values(lineItems.map((item) => ({ ...item, invoiceId: created.id })))
      .returning();
    return mapInvoice(created, savedItems);
  });
  res.status(201).json(CreateInvoiceResponse.parse(invoice));
  } catch (err) {
    if (err instanceof BatchInputError) { errorResponse(res, err.message); return; }
    throw err;
  }
});

router.get("/invoices/:id", async (req, res): Promise<void> => {
  const params = GetInvoiceParams.safeParse(req.params);
  if (!params.success) {
    errorResponse(res, params.error.message);
    return;
  }
  const [invoice] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, params.data.id));
  if (!invoice) {
    errorResponse(res, "Invoice not found.", 404);
    return;
  }
  const items = await db.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoice.id));
  res.json(GetInvoiceResponse.parse(mapInvoice(invoice, items)));
});

router.patch("/invoices/:id", async (req, res): Promise<void> => {
  const params = UpdateInvoiceParams.safeParse(req.params);
  const parsed = UpdateInvoiceBody.safeParse(req.body);
  if (!params.success) {
    errorResponse(res, params.error.message);
    return;
  }
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  if (parsed.data.date !== undefined && !validInvoiceDate(parsed.data.date)) {
    errorResponse(res, "Enter a valid invoice date (YYYY-MM-DD).");
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    errorResponse(res, "Choose at least one invoice field to update.");
    return;
  }
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(701562)`);
      const [existing] = await tx.select().from(invoicesTable)
        .where(eq(invoicesTable.id, params.data.id)).for("update");
      if (!existing) return null;
      const changes: Partial<typeof invoicesTable.$inferInsert> = {
        ...(parsed.data.date !== undefined ? { date: parsed.data.date } : {}),
        ...(parsed.data.paymentStatus !== undefined ? { paymentStatus: parsed.data.paymentStatus } : {}),
        ...(parsed.data.paymentStatus !== undefined && parsed.data.paymentStatus !== "Paid"
          ? { paymentMethod: null }
          : parsed.data.paymentMethod !== undefined ? { paymentMethod: parsed.data.paymentMethod } : {}),
        ...(parsed.data.deliveryStatus !== undefined ? { deliveryStatus: parsed.data.deliveryStatus } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
        ...(parsed.data.customerPhone !== undefined ? { customerPhone: parsed.data.customerPhone } : {}),
        ...(parsed.data.customerLocation !== undefined ? { customerLocation: parsed.data.customerLocation } : {}),
      };
      if (parsed.data.customerName !== undefined) {
        const name = canonicalCustomerName(parsed.data.customerName);
        if (!name) throw new InvoiceInputError("Enter a customer name.");
        const customers = await tx.select().from(customersTable);
        let customer = customers.find((row) => customerNameKey(row.name) === customerNameKey(name));
        if (!customer) {
          [customer] = await tx.insert(customersTable).values({
            name, phone: parsed.data.customerPhone ?? null, location: parsed.data.customerLocation ?? null,
          }).returning();
        }
        changes.customerId = customer.id;
        changes.customerName = customer.name;
        if (customer.id !== existing.customerId) {
          changes.customerPhone = parsed.data.customerPhone !== undefined ? parsed.data.customerPhone : customer.phone;
          changes.customerLocation = parsed.data.customerLocation !== undefined ? parsed.data.customerLocation : customer.location;
        }
      }
      let items = await tx.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, existing.id));
      if (parsed.data.items !== undefined) {
        const products = await tx.select().from(productsTable);
        const batches = await tx.select().from(purchasesTable);
        const otherLines = (await tx.select().from(invoiceItemsTable)).filter((row) => row.invoiceId !== existing.id);
        const seen = new Set<number>();
        const lines = parsed.data.items.map((input) => {
          if (input.id !== undefined && seen.has(input.id)) throw new InvoiceInputError("An invoice line was repeated.");
          if (input.id !== undefined) seen.add(input.id);
          const previous = input.id !== undefined ? items.find((item) => item.id === input.id) : undefined;
          if (input.id !== undefined && !previous) throw new InvoiceInputError("An item does not belong to this invoice. Reload and retry.");
          const product = products.find((row) => row.productCode === input.productId);
          const unchangedProduct = previous?.productCode === input.productId;
          if (!product || (!product.active && !unchangedProduct)) {
            throw new InvoiceInputError("Choose an active product for each new item.");
          }
          const unitPrice = input.unitPrice ?? (unchangedProduct ? previous!.unitPrice : product.price);
          const purchaseId = input.purchaseId !== undefined ? input.purchaseId : unchangedProduct ? previous!.purchaseId : null;
          const batch = batches.find((row) => row.id === purchaseId);
          return {
            invoiceId: existing.id,
            productCode: product.productCode,
            productName: unchangedProduct ? previous!.productName : product.name,
            unitType: unchangedProduct ? previous!.unitType : product.unitType,
            quantity: input.quantity,
            unitPrice,
            unitCost: unchangedProduct ? previous!.unitCost : batch ? rounded(batch.totalCost / batch.quantity) : product.cost,
            purchaseId,
            lineTotal: rounded(input.quantity * unitPrice),
          };
        });
        validateBatchAllocations(batches, otherLines, lines);
        // Preserve original imported totals/cost snapshots for metadata-only corrections.
        const sameItems = lines.length === items.length && lines.every((line, index) => {
          const previous = items.find((item) => item.id === parsed.data.items![index].id);
          return previous && previous.productCode === line.productCode
            && previous.quantity === line.quantity && previous.unitPrice === line.unitPrice;
        });
        const sameBatches = lines.every((line, index) => {
          const previous = items.find((item) => item.id === parsed.data.items![index].id);
          return previous && previous.purchaseId === line.purchaseId;
        });
        if (!sameItems) {
          changes.total = rounded(lines.reduce((value, line) => value + line.lineTotal, 0));
          changes.cost = rounded(lines.reduce((value, line) => value + line.quantity * line.unitCost, 0));
          changes.profit = rounded(changes.total - changes.cost);
        }
        if (!sameItems || !sameBatches) {
          await tx.delete(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, existing.id));
          items = await tx.insert(invoiceItemsTable).values(lines).returning();
        }
      }
      const feeChanged = parsed.data.deliveryFee !== undefined && rounded(parsed.data.deliveryFee) !== existing.deliveryFee;
      const payerChanged = parsed.data.chargeDelivery !== undefined && parsed.data.chargeDelivery !== existing.chargeDelivery;
      if (changes.total !== undefined || feeChanged || payerChanged) {
        Object.assign(changes, reviseInvoiceDelivery(
          existing,
          parsed.data.deliveryFee ?? existing.deliveryFee,
          parsed.data.chargeDelivery ?? existing.chargeDelivery,
          changes.total !== undefined ? { total: changes.total, cost: changes.cost! } : undefined,
        ));
      }
      const [updated] = Object.keys(changes).length > 0
        ? await tx.update(invoicesTable).set(changes).where(eq(invoicesTable.id, existing.id)).returning()
        : [existing];
      return mapInvoice(updated, items);
    });
    if (!result) { errorResponse(res, "Invoice not found.", 404); return; }
    res.json(UpdateInvoiceResponse.parse(result));
  } catch (err) {
    if (err instanceof InvoiceInputError || err instanceof BatchInputError) { errorResponse(res, err.message); return; }
    throw err;
  }
});

router.delete("/invoices/:id", async (req, res): Promise<void> => {
  const params = DeleteInvoiceParams.safeParse(req.params);
  if (!params.success) { errorResponse(res, params.error.message); return; }
  // The database cascades line-item removal; derived stock/reporting updates with it.
  const removed = await db.delete(invoicesTable).where(eq(invoicesTable.id, params.data.id))
    .returning({ id: invoicesTable.id });
  if (removed.length === 0) { errorResponse(res, "Invoice not found.", 404); return; }
  res.status(204).end();
});

router.get("/purchases", async (_req, res): Promise<void> => {
  const purchases = await db.select().from(purchasesTable).orderBy(desc(purchasesTable.date), desc(purchasesTable.id));
  const invoiceRows = await getInvoicesWithItems();
  res.json(
    GetPurchasesResponse.parse(
      purchases.map((purchase) => ({
        id: purchase.id,
        number: purchase.purchaseNumber,
        date: purchase.date,
        productId: purchase.productCode,
        productName: purchase.productName,
        supplier: purchase.supplier,
        batchMonth: purchase.batchMonth ?? purchase.date.slice(0, 7),
        supplierReference: purchase.supplierReference,
        ...batchSales(purchase, invoiceRows),
        quantity: purchase.quantity,
        unitCost: purchase.unitCost,
        shippingCost: purchase.shippingCost,
        totalCost: purchase.totalCost,
        status: purchase.status as "Pending" | "In Transit" | "Received",
      })),
    ),
  );
});

router.post("/purchases", async (req, res): Promise<void> => {
  const parsed = CreatePurchaseBody.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  if (parsed.data.date !== undefined && !validInvoiceDate(parsed.data.date)) {
    errorResponse(res, "Enter a valid purchase date (YYYY-MM-DD)."); return;
  }
  const [knownProduct] = await db.select().from(productsTable).where(eq(productsTable.productCode, parsed.data.productId));
  if (!knownProduct) { errorResponse(res, "Product not found.", 404); return; }
  const purchase = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(701563)`);
    const [product] = await tx
      .select()
      .from(productsTable)
      .where(eq(productsTable.productCode, parsed.data.productId));
    if (!product) throw new Error("Product not found.");
    const existing = await tx.select({ number: purchasesTable.purchaseNumber }).from(purchasesTable);
    const maxSequence = existing.reduce((max, row) => {
      const match = row.number.match(/(\d+)$/);
      return Math.max(max, match ? Number(match[1]) : 0);
    }, 0);
    const totalCost = rounded(parsed.data.quantity * parsed.data.unitCost + parsed.data.shippingCost);
    const [created] = await tx
      .insert(purchasesTable)
      .values({
        purchaseNumber: `PO-${String(maxSequence + 1).padStart(3, "0")}`,
        date: parsed.data.date ?? todayInOman(),
        batchMonth: parsed.data.batchMonth ?? (parsed.data.date ?? todayInOman()).slice(0, 7),
        supplierReference: parsed.data.supplierReference?.trim() || null,
        productCode: product.productCode,
        productName: product.name,
        supplier: parsed.data.supplier ?? null,
        quantity: parsed.data.quantity,
        unitCost: parsed.data.unitCost,
        shippingCost: parsed.data.shippingCost,
        totalCost,
        status: parsed.data.status,
      })
      .returning();
    if (parsed.data.status === "Received") {
      await tx
        .update(productsTable)
        .set({ cost: parsed.data.unitCost + parsed.data.shippingCost / parsed.data.quantity })
        .where(eq(productsTable.id, product.id));
    }
    return {
      id: created.id,
      number: created.purchaseNumber,
      date: created.date,
      productId: created.productCode,
      productName: created.productName,
      supplier: created.supplier,
      batchMonth: created.batchMonth!,
      supplierReference: created.supplierReference,
      soldQuantity: 0,
      remainingQuantity: created.quantity,
      sales: [],
      quantity: created.quantity,
      unitCost: created.unitCost,
      shippingCost: created.shippingCost,
      totalCost: created.totalCost,
      status: created.status as "Pending" | "In Transit" | "Received",
    };
  });
  res.status(201).json(CreatePurchaseResponse.parse(purchase));
});

router.post("/inventory/adjustments", async (req, res): Promise<void> => {
  const parsed = AdjustInventoryBody.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, parsed.error.message);
    return;
  }
  const [product] = await db
    .select()
    .from(productsTable)
    .where(eq(productsTable.productCode, parsed.data.productId));
  if (!product) {
    errorResponse(res, "Product not found.", 404);
    return;
  }
  const [adjustment] = await db
    .insert(inventoryAdjustmentsTable)
    .values({
      productCode: product.productCode,
      productName: product.name,
      quantityChange: parsed.data.quantityChange,
      reason: parsed.data.reason,
      date: todayInOman(),
    })
    .returning();
  res.status(201).json(
    AdjustInventoryResponse.parse({
      id: adjustment.id,
      productId: adjustment.productCode,
      productName: adjustment.productName,
      quantityChange: adjustment.quantityChange,
      reason: adjustment.reason,
      date: adjustment.date,
    }),
  );
});

export default router;
