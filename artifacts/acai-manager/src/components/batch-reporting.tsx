import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import type { MonthlyMetric, Purchase } from '@workspace/api-client-react';

const money = (v: number | null | undefined) => `OMR ${(Number(v) || 0).toLocaleString('en-OM', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
const qty = (v: number | null | undefined) => (Math.round((Number(v) || 0) * 1000) / 1000).toLocaleString('en-GB', { maximumFractionDigits: 3 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthLabel(value?: string | null) {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})/.exec(value);
  if (!m) return value;
  return `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}
export function shortMonth(value?: string | null) {
  const m = value ? /^(\d{4})-(\d{2})/.exec(value) : null;
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1].slice(2)}` : (value || '').slice(0, 6);
}
export function nextMonthFirst(month: string) {
  const m = /^(\d{4})-(\d{2})/.exec(month);
  if (!m) return '—';
  let y = Number(m[1]); let mo = Number(m[2]) + 1;
  if (mo > 12) { mo = 1; y += 1; }
  return `01 ${MONTHS[mo - 1]} ${y}`;
}
export const batchMonthOf = (p: Purchase) => p.batchMonth || p.date.slice(0, 7);
export const landedUnit = (p: Purchase) => p.quantity > 0 ? p.totalCost / p.quantity : 0;
export const batchLabel = (p: Purchase) => `${p.number} · ${monthLabel(batchMonthOf(p))}${p.supplierReference ? ` · ${p.supplierReference}` : ''}`;

export function MonthlyPerformanceTable({ months }: { months: MonthlyMetric[] }) {
  const chronologicalMonth = (value: string) => {
    const iso = /^(\d{4})-(\d{2})/.exec(value);
    if (iso) return Number(iso[1]) * 12 + Number(iso[2]) - 1;
    const [month, year] = value.split(' ');
    return Number(year) * 12 + MONTHS.indexOf(month);
  };
  const rows = [...months].sort((a, b) => chronologicalMonth(b.month) - chronologicalMonth(a.month));
  const totals = rows.reduce((s, m) => ({ revenue: s.revenue + m.revenue, profit: s.profit + m.profit }), { revenue: 0, profit: 0 });
  return <section className="panel monthly-panel" data-testid="panel-monthly-performance">
    <div className="panel-heading"><div><span className="eyebrow">MONTH BY MONTH</span><h2 className="display">Revenue and profit by month</h2><p>Every month with a recorded sale, plus the current month. Exact values.</p></div><span className="period-chip">{rows.length} months</span></div>
    {rows.length ? <div className="table-scroll"><table className="data-table monthly-table"><thead><tr><th>Month</th><th className="align-right">Revenue</th><th className="align-right">Gross profit</th><th className="align-right">Margin</th></tr></thead><tbody>
      {rows.map((m) => { const margin = m.revenue ? m.profit / m.revenue * 100 : 0; return <tr key={m.month} data-testid={`row-month-${m.month}`}>
        <td><b>{monthLabel(m.month)}</b></td>
        <td className="align-right mono">{money(m.revenue)}</td>
        <td className={`align-right mono ${m.profit < 0 ? 'neg-value' : 'pos-value'}`}>{money(m.profit)}</td>
        <td className="align-right mono"><span className="margin-cell"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, margin / 100))})` }} />{m.revenue ? `${margin.toFixed(1)}%` : '—'}</span></td>
      </tr>; })}
    </tbody><tfoot><tr><td>All months</td><td className="align-right mono">{money(totals.revenue)}</td><td className="align-right mono">{money(totals.profit)}</td><td className="align-right mono">{totals.revenue ? `${(totals.profit / totals.revenue * 100).toFixed(1)}%` : '—'}</td></tr></tfoot></table></div>
      : <div className="chart-empty">No sales recorded yet.</div>}
  </section>;
}

export function SupplierStatement({ purchases }: { purchases: Purchase[] }) {
  const months = useMemo(() => Array.from(new Set(purchases.map(batchMonthOf))).sort().reverse(), [purchases]);
  const suppliers = useMemo(() => Array.from(new Set(purchases.map((p) => p.supplier || ''))).sort(), [purchases]);
  const [month, setMonth] = useState('');
  const [supplier, setSupplier] = useState('__all');
  const activeMonth = month && months.includes(month) ? month : months[0] || '';
  const bills = purchases.filter((p) => batchMonthOf(p) === activeMonth && (supplier === '__all' || (p.supplier || '') === supplier));
  const full = bills.reduce((s, p) => s + p.totalCost, 0);
  const sold = bills.reduce((s, p) => s + (p.soldQuantity ?? 0), 0);
  const bought = bills.reduce((s, p) => s + p.quantity, 0);
  const unallocatedValue = bills.reduce((s, p) => s + (p.remainingQuantity ?? p.quantity) * landedUnit(p), 0);
  const allocatedCost = bills.reduce((s, p) => s + (p.soldQuantity ?? 0) * landedUnit(p), 0);
  const bySaleMonth = new Map<string, { qty: number; cost: number }>();
  bills.forEach((p) => (p.sales || []).forEach((s) => { const k = s.date.slice(0, 7); const r = bySaleMonth.get(k) || { qty: 0, cost: 0 }; r.qty += s.quantity; r.cost += s.quantity * landedUnit(p); bySaleMonth.set(k, r); }));
  const saleMonths = Array.from(bySaleMonth.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  if (!purchases.length) return null;
  return <section className="panel statement-panel" data-testid="panel-supplier-statement">
    <div className="panel-heading statement-head"><div><span className="eyebrow">SUPPLIER STATEMENT</span><h2 className="display">Monthly purchase bill</h2><p>The full bill for a batch month is payable on the first of the following month, regardless of how much has sold.</p></div>
      <div className="statement-filters">
        <label className="field"><span className="field-label">Batch month</span><select className="control" value={activeMonth} onChange={(e) => setMonth(e.target.value)} data-testid="select-statement-month">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
        {suppliers.length > 1 && <label className="field"><span className="field-label">Supplier</span><select className="control" value={supplier} onChange={(e) => setSupplier(e.target.value)} data-testid="select-statement-supplier"><option value="__all">All suppliers</option>{suppliers.map((s) => <option key={s || '__none'} value={s}>{s || 'No supplier named'}</option>)}</select></label>}
      </div></div>
    <div className="statement-kpis">
      <div className="statement-bill"><span>Full bill amount</span><strong className="mono" data-testid="text-statement-full-bill">{money(full)}</strong><small>{bills.length} batch{bills.length === 1 ? '' : 'es'} · {qty(bought)} units · all received and pending stock</small></div>
      <div><span>Payment due</span><strong className="mono" data-testid="text-statement-due">{nextMonthFirst(activeMonth)}</strong><small>First day of the month after {monthLabel(activeMonth)}</small></div>
      <div><span>Outstanding unpaid</span><strong className="mono">Not tracked</strong><small>No supplier payment ledger. This is the full bill amount, not a verified unpaid balance.</small></div>
      <div><span>Batch unallocated balance</span><strong className="mono">{money(unallocatedValue)}</strong><small>{qty(bought - sold)} units not yet assigned to invoices. Not the same as overall stock on hand: unassigned and legacy sales are not deducted here.</small></div>
    </div>
    <div className="statement-split">
      <div><h3>Batches in this bill</h3>
        {bills.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Batch</th><th>Product</th><th>Bill ref</th><th className="align-right">Qty</th><th className="align-right">Sold</th><th className="align-right">Unallocated</th><th className="align-right">Landed unit</th><th className="align-right">Bill total</th></tr></thead><tbody>
          {bills.map((p) => <tr key={p.id}><td className="mono strong-text">{p.number}<small className="cell-sub">{p.supplier || 'No supplier'} · {p.status}</small></td><td>{p.productName}</td><td className="mono">{p.supplierReference || '—'}</td><td className="align-right mono">{qty(p.quantity)}</td><td className="align-right mono">{qty(p.soldQuantity)}</td><td className="align-right mono">{qty(p.remainingQuantity ?? p.quantity)}</td><td className="align-right mono">{money(landedUnit(p))}</td><td className="align-right mono">{money(p.totalCost)}</td></tr>)}
        </tbody></table></div> : <div className="chart-empty">No batches match this month and supplier.</div>}
      </div>
      <div><h3>Batch sales by sale month</h3>
        {saleMonths.length ? <table className="data-table"><thead><tr><th>Sale month</th><th className="align-right">Qty</th><th className="align-right">Batch cost</th></tr></thead><tbody>{saleMonths.map(([k, r]) => <tr key={k}><td>{monthLabel(k)}{k !== activeMonth && <small className="cell-sub">Cross-month sale</small>}</td><td className="align-right mono">{qty(r.qty)}</td><td className="align-right mono">{money(r.cost)}</td></tr>)}</tbody><tfoot><tr><td>Allocated</td><td className="align-right mono">{qty(sold)}</td><td className="align-right mono">{money(allocatedCost)}</td></tr></tfoot></table> : <div className="chart-empty">No invoices assigned to these batches yet.</div>}
      </div>
    </div>
    {bills.some((p) => p.sales?.length) && <div className="statement-invoices"><h3>Assigned invoices</h3><div className="table-scroll"><table className="data-table"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Batch</th><th className="align-right">Qty</th></tr></thead><tbody>
      {bills.flatMap((p) => (p.sales || []).map((s) => ({ p, s }))).sort((a, b) => a.s.date.localeCompare(b.s.date)).map(({ p, s }, i) => <tr key={`${p.id}-${s.invoiceId}-${i}`}><td><Link href={`/invoices/${s.invoiceId}`} className="strong-link mono">{s.number}</Link></td><td>{s.date.slice(0, 10)}</td><td>{s.customerName}</td><td className="mono">{p.number}</td><td className="align-right mono">{qty(s.quantity)}</td></tr>)}
    </tbody></table></div></div>}
  </section>;
}
