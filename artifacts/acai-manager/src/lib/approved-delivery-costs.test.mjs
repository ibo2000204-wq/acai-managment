import { test } from "node:test";
import assert from "node:assert/strict";
import { isApprovedDeliveryOrder, pendingApprovedDeliveryCosts } from "./approved-delivery-costs.ts";

const invoice = (values = {}) => ({
  number: "INV-550", customerName: "BTW", date: "2026-10-24",
  deliveryFee: 0, chargeDelivery: false, ...values,
});
test("only the four exact approved orders are selected", () => {
  const rows = [
    invoice(), invoice({ number: "INV-567", date: "2026-10-28" }),
    invoice({ number: "INV-570", customerName: "One million", date: "2026-10-29" }),
    invoice({ number: "INV-562", customerName: "Açaí Spot", date: "2026-10-28" }),
    invoice({ number: "INV-548", customerName: "Açaí Spot" }),
    invoice({ number: "INV-549", customerName: "Açaí Spot" }),
    invoice({ number: "INV-559", customerName: "Açaí Spot", date: "2026-10-27" }),
    invoice({ number: "INV-583", customerName: "Açaí Spot", date: "2026-11-01" }),
    invoice({ number: "INV-999", date: "2026-11-02" }),
  ];
  assert.deepEqual(pendingApprovedDeliveryCosts(rows).map((i) => i.number), ["INV-550", "INV-567", "INV-570", "INV-562"]);
});
test("invoice number alone is not enough to change a record", () => {
  assert.equal(isApprovedDeliveryOrder(invoice({ customerName: "Other business" })), false);
  assert.equal(isApprovedDeliveryOrder(invoice({ date: "2026-11-02" })), false);
});
test("retry skips already-applied absorbed fees, but corrects customer-paid fees", () => {
  assert.deepEqual(pendingApprovedDeliveryCosts([invoice({ deliveryFee: 2 })]), []);
  assert.equal(pendingApprovedDeliveryCosts([invoice({ deliveryFee: 2, chargeDelivery: true })]).length, 1);
  assert.equal(pendingApprovedDeliveryCosts([invoice({ deliveryFee: 3 })]).length, 1);
});
