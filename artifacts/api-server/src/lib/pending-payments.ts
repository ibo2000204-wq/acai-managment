import { canonicalCustomerName, customerNameKey } from "./customer-names";

type PaymentRow = {
  id: number;
  invoiceNumber: string;
  customerId: number | null;
  customerName: string;
  date: string;
  total: number;
  paymentStatus: string;
};

type PendingInvoice = {
  id: number; number: string; date: string; amount: number;
  daysOutstanding: number; paymentStatus: "Unpaid" | "Overdue";
};
type PendingCustomer = {
  customerId: number | null; customerName: string; unpaidTotal: number;
  invoiceCount: number; oldestInvoiceDate: string; daysOutstanding: number;
  invoices: PendingInvoice[];
};

export function buildPendingPayments(rows: PaymentRow[], now = new Date()) {
  const asOfDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Muscat", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
  // Compare calendar dates, not 24-hour durations from the invoice's midnight.
  const elapsed = (date: string) => Math.max(0, Math.floor(
    (Date.parse(`${asOfDate}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000,
  ));
  const groups = new Map<string, PendingCustomer>();
  for (const row of rows) {
    if (row.paymentStatus === "Paid") continue;
    const key = row.customerId == null ? `name:${customerNameKey(row.customerName)}` : `id:${row.customerId}`;
    const group = groups.get(key) ?? {
      customerId: row.customerId, customerName: canonicalCustomerName(row.customerName),
      unpaidTotal: 0, invoiceCount: 0, oldestInvoiceDate: row.date,
      daysOutstanding: 0, invoices: [],
    };
    group.unpaidTotal += row.total;
    group.invoiceCount++;
    if (row.date < group.oldestInvoiceDate) group.oldestInvoiceDate = row.date;
    group.invoices.push({
      id: row.id, number: row.invoiceNumber, date: row.date, amount: row.total,
      daysOutstanding: elapsed(row.date), paymentStatus: row.paymentStatus === "Overdue" ? "Overdue" : "Unpaid",
    });
    groups.set(key, group);
  }
  const pendingPayments = [...groups.values()].map((group) => ({
    ...group,
    unpaidTotal: Math.round((group.unpaidTotal + Number.EPSILON) * 1000) / 1000,
    daysOutstanding: elapsed(group.oldestInvoiceDate),
    invoices: group.invoices.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id),
  })).sort((a, b) => b.daysOutstanding - a.daysOutstanding || b.unpaidTotal - a.unpaidTotal || a.customerName.localeCompare(b.customerName));
  return { asOfDate, pendingPayments };
}
