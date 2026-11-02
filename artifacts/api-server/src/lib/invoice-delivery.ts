const round = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

export function invoiceWithDelivery(productTotal: number, productCost: number, fee: number, chargeDelivery: boolean) {
  const deliveryFee = round(fee);
  const total = round(productTotal + (chargeDelivery ? deliveryFee : 0));
  const cost = round(productCost + deliveryFee);
  return { deliveryFee, chargeDelivery, total, cost, profit: round(total - cost) };
}

// Fee-only corrections use saved product totals, not today's catalog costs.
export function reviseInvoiceDelivery(
  existing: { total: number; cost: number; deliveryFee: number; chargeDelivery: boolean },
  fee: number,
  chargeDelivery: boolean,
  changedProducts?: { total: number; cost: number },
) {
  return invoiceWithDelivery(
    changedProducts?.total ?? round(existing.total - (existing.chargeDelivery ? existing.deliveryFee : 0)),
    changedProducts?.cost ?? round(existing.cost - existing.deliveryFee),
    fee,
    chargeDelivery,
  );
}
