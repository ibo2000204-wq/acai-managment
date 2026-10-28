import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPendingPayments } from "./pending-payments.ts";

const row = (overrides = {}) => ({
  id: 1, invoiceNumber: "TEST-1", customerId: 10, customerName: "Example Cafe",
  date: "2026-10-24", total: 10, paymentStatus: "Unpaid", ...overrides,
});
const now = new Date("2026-10-28T08:00:00Z");

test("groups unpaid and overdue invoices, excludes paid, reconciles balance", () => {
  const { pendingPayments: [group] } = buildPendingPayments([
    row(), row({ id: 2, date: "2026-10-27", total: 0.2, paymentStatus: "Overdue" }),
    row({ id: 3, total: 100, paymentStatus: "Paid" }),
  ], now);
  assert.equal(group.invoiceCount, 2);
  assert.equal(group.unpaidTotal, 10.2);
  assert.equal(group.daysOutstanding, 4);
  assert.deepEqual(group.invoices.map((i) => i.daysOutstanding), [4, 1]);
});
test("age uses Muscat calendar midnight, not UTC or fractional days", () => {
  const result = buildPendingPayments([row({ date: "2026-10-28" })], new Date("2026-10-28T20:01:00Z"));
  assert.equal(result.asOfDate, "2026-10-29");
  assert.equal(result.pendingPayments[0].daysOutstanding, 1);
});
test("same-day and future invoices never have negative age", () => {
  for (const date of ["2026-10-28", "2026-10-30"]) {
    assert.equal(buildPendingPayments([row({ date })], now).pendingPayments[0].daysOutstanding, 0);
  }
});
test("oldest unpaid invoice determines age; paying it reduces age; paid/deleted vanish", () => {
  const rows = [row(), row({ id: 2, date: "2026-10-27" })];
  assert.equal(buildPendingPayments(rows, now).pendingPayments[0].daysOutstanding, 4);
  rows[0].paymentStatus = "Paid";
  assert.equal(buildPendingPayments(rows, now).pendingPayments[0].daysOutstanding, 1);
  rows[1].paymentStatus = "Paid";
  assert.deepEqual(buildPendingPayments(rows, now).pendingPayments, []);
  assert.deepEqual(buildPendingPayments([], now).pendingPayments, []);
});
test("distinct customer IDs stay separate; oldest balances come first", () => {
  const result = buildPendingPayments([row({ customerId: 11, date: "2026-10-27" }), row()], now);
  assert.deepEqual(result.pendingPayments.map((c) => c.customerId), [10, 11]);
});
