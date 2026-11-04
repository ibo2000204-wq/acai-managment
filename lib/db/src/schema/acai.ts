import {
  type AnyPgColumn,
  boolean,
  date,
  integer,
  numeric,
  pgTable,
  pgSequence,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// The workbook ends at INV-560; deleted invoice numbers must not be recycled.
export const invoiceNumberSequence = pgSequence("acai_invoice_number_seq", { startWith: 561 });

export const productsTable = pgTable("acai_products", {
  id: serial("id").primaryKey(),
  productCode: text("product_code").notNull().unique(),
  name: text("name").notNull(),
  unitType: text("unit_type").notNull(),
  cost: numeric("cost", { precision: 12, scale: 3, mode: "number" }).notNull().default(0),
  price: numeric("price", { precision: 12, scale: 3, mode: "number" }).notNull().default(0),
  startingStock: numeric("starting_stock", { precision: 12, scale: 3, mode: "number" }).notNull().default(0),
  reorderPoint: numeric("reorder_point", { precision: 12, scale: 3, mode: "number" }).notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customersTable = pgTable("acai_customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  location: text("location"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoicesTable = pgTable("acai_invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: text("invoice_number").notNull().unique(),
  date: date("date", { mode: "string" }).notNull(),
  customerId: integer("customer_id").references(() => customersTable.id),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone"),
  customerLocation: text("customer_location"),
  paymentStatus: text("payment_status").notNull().default("Unpaid"),
  paymentMethod: text("payment_method"),
  affectsStock: boolean("affects_stock").notNull().default(true),
  deliveryFee: numeric("delivery_fee", { precision: 14, scale: 3, mode: "number" }).notNull().default(0),
  chargeDelivery: boolean("charge_delivery").notNull().default(false),
  deliveryStatus: text("delivery_status").notNull().default("Pending"),
  notes: text("notes").notNull().default(""),
  currency: text("currency").notNull().default("OMR"),
  total: numeric("total", { precision: 14, scale: 3, mode: "number" }).notNull().default(0),
  cost: numeric("cost", { precision: 14, scale: 3, mode: "number" }).notNull().default(0),
  profit: numeric("profit", { precision: 14, scale: 3, mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoiceItemsTable = pgTable("acai_invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoicesTable.id, { onDelete: "cascade" }),
  productCode: text("product_code").notNull(),
  productName: text("product_name").notNull(),
  unitType: text("unit_type").notNull(),
  quantity: numeric("quantity", { precision: 12, scale: 3, mode: "number" }).notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 3, mode: "number" }).notNull(),
  unitCost: numeric("unit_cost", { precision: 12, scale: 3, mode: "number" }).notNull(),
  lineTotal: numeric("line_total", { precision: 14, scale: 3, mode: "number" }).notNull(),
  purchaseId: integer("purchase_id").references((): AnyPgColumn => purchasesTable.id),
});

export const purchasesTable = pgTable("acai_purchases", {
  id: serial("id").primaryKey(),
  purchaseNumber: text("purchase_number").notNull().unique(),
  date: date("date", { mode: "string" }).notNull(),
  productCode: text("product_code").notNull(),
  productName: text("product_name").notNull(),
  supplier: text("supplier"),
  batchMonth: text("batch_month"),
  supplierReference: text("supplier_reference"),
  quantity: numeric("quantity", { precision: 12, scale: 3, mode: "number" }).notNull(),
  unitCost: numeric("unit_cost", { precision: 12, scale: 3, mode: "number" }).notNull(),
  shippingCost: numeric("shipping_cost", { precision: 12, scale: 3, mode: "number" }).notNull().default(0),
  totalCost: numeric("total_cost", { precision: 14, scale: 3, mode: "number" }).notNull(),
  status: text("status").notNull().default("Pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const inventoryAdjustmentsTable = pgTable("acai_inventory_adjustments", {
  id: serial("id").primaryKey(),
  productCode: text("product_code").notNull(),
  productName: text("product_name").notNull(),
  quantityChange: numeric("quantity_change", { precision: 12, scale: 3, mode: "number" }).notNull(),
  reason: text("reason").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAcaiProductSchema = createInsertSchema(productsTable).omit({ id: true, createdAt: true });
export const insertAcaiCustomerSchema = createInsertSchema(customersTable).omit({ id: true, createdAt: true });
export const insertAcaiInvoiceSchema = createInsertSchema(invoicesTable).omit({ id: true, createdAt: true });
export const insertAcaiInvoiceItemSchema = createInsertSchema(invoiceItemsTable).omit({ id: true });
export const insertAcaiPurchaseSchema = createInsertSchema(purchasesTable).omit({ id: true, createdAt: true });
export const insertAcaiInventoryAdjustmentSchema = createInsertSchema(inventoryAdjustmentsTable).omit({ id: true, createdAt: true });

export type InsertAcaiProduct = z.infer<typeof insertAcaiProductSchema>;
export type InsertAcaiCustomer = z.infer<typeof insertAcaiCustomerSchema>;
export type InsertAcaiInvoice = z.infer<typeof insertAcaiInvoiceSchema>;
export type InsertAcaiInvoiceItem = z.infer<typeof insertAcaiInvoiceItemSchema>;
export type InsertAcaiPurchase = z.infer<typeof insertAcaiPurchaseSchema>;
export type InsertAcaiInventoryAdjustment = z.infer<typeof insertAcaiInventoryAdjustmentSchema>;
export type AcaiProduct = typeof productsTable.$inferSelect;
export type AcaiCustomer = typeof customersTable.$inferSelect;
export type AcaiInvoice = typeof invoicesTable.$inferSelect;
export type AcaiInvoiceItem = typeof invoiceItemsTable.$inferSelect;
export type AcaiPurchase = typeof purchasesTable.$inferSelect;
export type AcaiInventoryAdjustment = typeof inventoryAdjustmentsTable.$inferSelect;
