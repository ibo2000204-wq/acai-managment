import assert from "node:assert/strict";
import { test } from "node:test";
import { validateBatchAllocations } from "./purchase-batches";

const batches = [
  { id: 1, productCode: "ACAI", status: "Received", quantity: 10 },
  { id: 2, productCode: "ACAI", status: "Received", quantity: 5 },
  { id: 3, productCode: "ACAI", status: "Pending", quantity: 20 },
];
test("unassigned stock remains supported without allocating historical records", () => {
  assert.doesNotThrow(() => validateBatchAllocations(batches, [], [{ productCode: "ACAI", quantity: 99, purchaseId: null }]));
});
test("split allocations consume each batch separately including fractional units", () => {
  assert.doesNotThrow(() => validateBatchAllocations(batches,
    [{ purchaseId: 1, productCode: "ACAI", quantity: 7.5 }],
    [{ purchaseId: 1, productCode: "ACAI", quantity: 2.5 }, { purchaseId: 2, productCode: "ACAI", quantity: 5 }]));
});
test("combined duplicate lines cannot oversell a batch", () => {
  assert.throws(() => validateBatchAllocations(batches, [], [
    { purchaseId: 1, productCode: "ACAI", quantity: 6 },
    { purchaseId: 1, productCode: "ACAI", quantity: 5 },
  ]), /enough/);
});
test("wrong product, non-received and missing batch are rejected", () => {
  for (const line of [
    { purchaseId: 1, productCode: "OTHER", quantity: 1 },
    { purchaseId: 3, productCode: "ACAI", quantity: 1 },
    { purchaseId: 9, productCode: "ACAI", quantity: 1 },
  ]) assert.throws(() => validateBatchAllocations(batches, [], [line]), /received/);
});
test("replacing an invoice uses only other invoice allocations", () => {
  assert.doesNotThrow(() => validateBatchAllocations(batches,
    [{ purchaseId: 1, productCode: "ACAI", quantity: 8 }],
    [{ purchaseId: 1, productCode: "ACAI", quantity: 2 }]));
  assert.throws(() => validateBatchAllocations(batches,
    [{ purchaseId: 1, productCode: "ACAI", quantity: 8 }],
    [{ purchaseId: 1, productCode: "ACAI", quantity: 3 }]), /enough/);
});
