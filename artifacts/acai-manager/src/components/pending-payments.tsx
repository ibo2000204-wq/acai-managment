import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, ChevronDown, Search, Wallet } from 'lucide-react';
import type { PendingPaymentCustomer } from '@workspace/api-client-react';

const omr = (v: number) => `OMR ${(Number(v) || 0).toLocaleString('en-OM', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`;
const cal = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ageTone = (n: number) => n >= 30 ? 'age-old' : n >= 14 ? 'age-mid' : 'age-new';

export function PendingPayments({ groups, asOfDate }: { groups: PendingPaymentCustomer[]; asOfDate: string }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const total = groups.reduce((s, g) => s + g.unpaidTotal, 0);
  const count = groups.reduce((s, g) => s + g.invoiceCount, 0);
  const shown = groups.filter((g) => !q.trim() || norm(g.customerName).includes(norm(q.trim())));
  return <section className="panel pending-panel" data-testid="section-pending-payments">
    <div className="panel-heading">
      <div><span className="eyebrow">RECEIVABLES</span><h2 className="display">Pending payments</h2>
        <p>Age = calendar days since the invoice date (Muscat time, as of {cal(asOfDate)}). It is not a due date — an old invoice isn’t automatically overdue.</p></div>
      <div className="pending-total"><small>Total receivable</small><strong className="display" data-testid="text-pending-total">{omr(total)}</strong><small>{count} unpaid invoice{count === 1 ? '' : 's'} · {groups.length} customer{groups.length === 1 ? '' : 's'}</small></div>
    </div>
    {!groups.length ? <div className="pending-empty"><Wallet size={20} /><b>Everything is paid.</b><span>No unpaid or overdue invoices right now.</span></div> : <>
      <label className="search-control pending-search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by customer" aria-label="Filter pending customers" data-testid="input-pending-search" /></label>
      {!shown.length ? <p className="pending-none">No pending customer matches “{q}”.</p> :
      <ul className="pending-list">{shown.map((g, gi) => {
        const key = `${g.customerId ?? 'n'}-${g.customerName}`;
        const isOpen = !!open[key];
        return <li key={key} className="pending-group">
          <button type="button" className="pending-row" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))} data-testid={`button-pending-customer-${gi}`}>
            <span className="pending-name"><b>{g.customerName}</b><small>{g.invoiceCount} unpaid · oldest {cal(g.oldestInvoiceDate)}</small></span>
            <span className={`age-chip ${ageTone(g.daysOutstanding)}`}>{g.oldestInvoiceDate > asOfDate ? 'Future-dated' : `${days(g.daysOutstanding)} old`}</span>
            <strong className="mono pending-amt">{omr(g.unpaidTotal)}</strong>
            <ChevronDown size={15} className={isOpen ? 'chev-open' : ''} />
          </button>
          {isOpen && <ul className="pending-invoices">{g.invoices.map((inv) => <li key={inv.id}>
            <Link href={`/invoices/${inv.id}`} className="pending-inv" data-testid={`link-pending-invoice-${inv.id}`}>
              <span className="mono strong-link">{inv.number}</span>
              <span className="pending-inv-date">{cal(inv.date)} · {inv.date > asOfDate ? 'Future-dated invoice' : `${days(inv.daysOutstanding)} since invoice`}</span>
              <span className={`status-pill status-${inv.paymentStatus.toLowerCase()}`}><i />{inv.paymentStatus}</span>
              <b className="mono">{omr(inv.amount)}</b><ArrowRight size={13} />
            </Link></li>)}</ul>}
        </li>;
      })}</ul>}
    </>}
  </section>;
}
