import type { Invoice } from "@workspace/api-client-react";

// Explicitly approved historical orders only; never a default for future orders.
const approvedOrders = [
  { number: "INV-550", customer: "btw", date: "2026-10-24" },
  { number: "INV-567", customer: "btw", date: "2026-10-28" },
  { number: "INV-570", customer: "one million", date: "2026-10-29" },
  { number: "INV-562", customer: "acai spot", date: "2026-10-28" },
] as const;

type DeliveryInvoice = Pick<Invoice, "number" | "customerName" | "date" | "deliveryFee" | "chargeDelivery">;
const normalizedName = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

export function isApprovedDeliveryOrder(invoice: DeliveryInvoice) {
  return approvedOrders.some((order) => order.number === invoice.number
    && order.customer === normalizedName(invoice.customerName)
    && order.date === invoice.date.slice(0, 10));
}

export function pendingApprovedDeliveryCosts<T extends DeliveryInvoice>(invoices: T[]): T[] {
  return invoices.filter((invoice) => isApprovedDeliveryOrder(invoice)
    && (invoice.deliveryFee !== 2 || invoice.chargeDelivery !== false));
}
