import type { InvoiceLine } from '@workspace/api-client-react';

export const qtyLabel = (n: number) => Number(n).toLocaleString('en-OM', { maximumFractionDigits: 3 });
const money = (n: number) => (Number(n) || 0).toLocaleString('en-OM', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function InvoiceLinePreview({ items, invoiceId }: { items: InvoiceLine[]; invoiceId: number }) {
  if (!items.length) return <span className="ilp-empty">No items</span>;
  return <div className="ilp" data-testid={`items-invoice-${invoiceId}`}>
    <div className="ilp-row ilp-head" aria-hidden="true"><span>Product</span><span>Qty</span><span>Unit price</span></div>
    {items.map((it) => <div className="ilp-row" key={it.id}>
      <span className="ilp-name" title={it.productName}>{it.productName}</span>
      <span className="ilp-qty mono">{qtyLabel(it.quantity)} <small>{it.unitType}</small></span>
      <span className="ilp-price mono"><span className="ilp-sr">Unit price </span>{money(it.unitPrice)}<small>/{it.unitType}</small></span>
    </div>)}
  </div>;
}
