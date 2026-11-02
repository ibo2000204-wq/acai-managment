import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceWithDelivery, reviseInvoiceDelivery } from "./invoice-delivery.ts";

test("no fee preserves product revenue, cost and profit", () => {
  assert.deepEqual(invoiceWithDelivery(20, 12, 0, false), {
    deliveryFee: 0, chargeDelivery: false, total: 20, cost: 12, profit: 8,
  });
});
test("absorbed fee raises cost and reduces profit, without charging customer", () => {
  assert.deepEqual(invoiceWithDelivery(20, 12, 2, false), {
    deliveryFee: 2, chargeDelivery: false, total: 20, cost: 14, profit: 6,
  });
});
test("charged fee raises both revenue and cost, leaving product profit unchanged", () => {
  assert.deepEqual(invoiceWithDelivery(20, 12, 2, true), {
    deliveryFee: 2, chargeDelivery: true, total: 22, cost: 14, profit: 8,
  });
});
test("repeated charged/absorbed edits never double-count fees", () => {
  let saved = invoiceWithDelivery(20, 12, 2, true);
  for (let i = 0; i < 5; i++) {
    saved = reviseInvoiceDelivery(saved, 3, false);
    assert.equal(saved.total, 20);
    assert.equal(saved.cost, 15);
    saved = reviseInvoiceDelivery(saved, 2, true);
    assert.equal(saved.total, 22);
    assert.equal(saved.cost, 14);
  }
  assert.deepEqual(reviseInvoiceDelivery(saved, 0, false), invoiceWithDelivery(20, 12, 0, false));
});
test("line corrections and fee corrections combine exactly once", () => {
  const original = invoiceWithDelivery(20, 12, 2, true);
  assert.deepEqual(reviseInvoiceDelivery(original, 3, false, { total: 40, cost: 24 }), invoiceWithDelivery(40, 24, 3, false));
});
test("fee-only corrections preserve imported/saved product cost snapshots", () => {
  const original = { total: 38, cost: 27.2, deliveryFee: 0, chargeDelivery: false };
  const saved = reviseInvoiceDelivery(original, 2, true);
  assert.equal(saved.cost, 29.2);
  assert.equal(saved.total, 40);
  assert.equal(saved.profit, 10.8);
  assert.equal(reviseInvoiceDelivery(saved, 2, false).profit, 8.8);
});
test("OMR uses three decimal places, including fractional fees and loss", () => {
  assert.deepEqual(invoiceWithDelivery(4, 2.55, 2.005, false), {
    deliveryFee: 2.005, chargeDelivery: false, total: 4, cost: 4.555, profit: -0.555,
  });
});
