import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { invoiceCompany, invoicePaymentLabel } from '@/lib/invoice-company';
import { useInvoicePdf } from '@/hooks/use-invoice-pdf';
import { InvoiceDeleteControl } from '@/components/invoice-delete';
import { InvoiceLinePreview, qtyLabel } from '@/components/invoice-line-preview';
import { DeliveryFeeFields } from '@/components/delivery-fee-fields';
import { ApprovedDeliveryCosts } from '@/components/approved-delivery-costs';
import { CustomerPicker } from '@/components/customer-picker';
import { PendingPayments } from '@/components/pending-payments';
import { MonthlyPerformanceTable, SupplierStatement, batchLabel, batchMonthOf, landedUnit, monthLabel, shortMonth } from '@/components/batch-reporting';
import type { Invoice } from '@workspace/api-client-react';
import type * as React from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, useSearch, Router as WouterRouter, Link, useRoute } from 'wouter';
import {
  Activity, ArrowRight, ArrowUpRight, Boxes, ChartNoAxesCombined, Check,
  ChevronDown, CircleAlert, ClipboardList, Clock3, CreditCard, FileText, Filter,
  LayoutDashboard, MapPin, Menu, Minus, Package, Plus, Printer, Search, Share2, ShoppingBag,
  ShoppingCart, Sparkles, Users, X,
} from 'lucide-react';
import {
  getGetCustomersQueryKey, getGetDashboardQueryKey, getGetInvoicesQueryKey, getGetInvoiceQueryKey,
  getGetProductsQueryKey, getGetPurchasesQueryKey, useAdjustInventory, useCreateCustomer,
  useCreateInvoice, useCreateProduct, useCreatePurchase, useGetCustomers, useGetDashboard,
  useGetInvoice, useGetInvoices, useGetProducts, useGetPurchases, useHealthCheck,
  useUpdateInvoice, useUpdateProduct,
} from '@workspace/api-client-react';

const queryClient = new QueryClient();
const omr = (value: number | null | undefined) => `OMR ${(Number(value) || 0).toLocaleString('en-OM', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`;
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

function Router() {
  const [location] = useLocation();
  return <RoutedErrorBoundary resetKey={location}><div className="app-shell">
    <Sidebar />
    <main className="main-frame">
      <Topbar />
      <div className="page-wrap">
        <Switch>
          <Route path="/" component={DashboardPage} />
          <Route path="/invoices" component={InvoicesPage} />
          <Route path="/invoices/new" component={NewInvoicePage} />
          <Route path="/invoices/:id/edit" component={InvoiceEditPage} />
          <Route path="/invoices/:id" component={InvoiceDetailPage} />
          <Route path="/inventory" component={InventoryPage} />
          <Route path="/customers" component={CustomersPage} />
          <Route path="/purchases" component={PurchasesPage} />
          <Route component={NotFound} />
        </Switch>
      </div>
    </main>
  </div></RoutedErrorBoundary>;
}

function RoutedErrorBoundary({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  return <ErrorBoundary resetKey={resetKey}>{children}</ErrorBoundary>;
}

const navItems = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/invoices', label: 'Invoices', icon: FileText },
  { href: '/inventory', label: 'Inventory', icon: Boxes },
  { href: '/customers', label: 'Customers', icon: Users },
  { href: '/purchases', label: 'Purchases', icon: ShoppingCart },
];

function Sidebar() {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const health = useHealthCheck();
  return <>
    {open && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="brand">
        <div className="brand-mark"><span /><span /><span /></div>
        <div><strong>AÇAI</strong><small>DISTRIBUTION · OMAN</small></div>
        <button className="icon-btn mobile-close" onClick={() => setOpen(false)} aria-label="Close menu"><X size={17} /></button>
      </div>
      <div className="workspace-label">BUSINESS DESK <span className="live-dot" /></div>
      <nav className="nav-list">
        {navItems.map((item) => {
          const active = item.href === '/' ? location === '/' : location.startsWith(item.href);
          const Icon = item.icon;
          return <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`nav-item ${active ? 'nav-active' : ''}`} data-testid={`link-nav-${item.label.toLowerCase()}`}>
            <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{item.label === 'Invoices' && <span className="nav-arrow">↗</span>}
          </Link>;
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="side-note"><span className="side-note-icon"><Sparkles size={15} /></span><div><b>Berry operations</b><small>Everything, in one place.</small></div></div>
        <div className="connection"><span className={`live-dot ${health.isError ? 'dot-error' : ''}`} />{health.isLoading ? 'Checking connection' : health.isError ? 'Connection issue' : 'All systems operational'}</div>
        <div className="side-footer">MUSCAT, OMAN <span>v1.0</span></div>
      </div>
    </aside>
    <button className="mobile-menu icon-btn" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
  </>;
}

function Topbar() {
  const [location] = useLocation();
  const titles: Record<string, string> = { '/': 'Overview', '/invoices': 'Invoices', '/invoices/new': 'New invoice', '/inventory': 'Inventory', '/customers': 'Customers', '/purchases': 'Purchases' };
  const title = location.startsWith('/invoices/') && location !== '/invoices/new' ? 'Invoice details' : titles[location] || 'Business desk';
  return <header className="topbar">
    <div className="topbar-title"><span className="crumb">ACAI /</span><span>{title}</span></div>
    <div className="topbar-right"><span className="date-chip"><Clock3 size={14} />{new Date().toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })}</span><span className="avatar">AD</span></div>
  </header>;
}

function PageHeading({ eyebrow, title, detail, action }: { eyebrow: string; title: string; detail?: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1 className="display">{title}</h1>{detail && <p>{detail}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}

function Button({ children, variant = 'primary', onClick, type = 'button', disabled, className = '' }: { children: ReactNode; variant?: 'primary' | 'subtle' | 'outline' | 'danger'; onClick?: () => void; type?: 'button' | 'submit'; disabled?: boolean; className?: string }) {
  return <button type={type} onClick={onClick} disabled={disabled} className={`btn btn-${variant} ${className}`}>{children}</button>;
}
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) { return <label className="field"><span className="field-label">{label}</span>{children}{hint && <small className="field-hint">{hint}</small>}</label>; }
type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { 'data-testid'?: string };
type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { 'data-testid'?: string };
function Input({ className = '', ...props }: InputProps) { return <input {...props} className={`control ${className}`} />; }
function Select({ className = '', ...props }: SelectProps) { return <select {...props} className={`control ${className}`} />; }
function LoadingRows({ count = 4 }: { count?: number }) { return <div className="skeleton-stack">{Array.from({ length: count }, (_, i) => <div className="skeleton-row" key={i}><span /><span /><span /></div>)}</div>; }
function ErrorState({ onRetry }: { onRetry: () => void }) { return <div className="empty-state"><CircleAlert size={21} /><b>Couldn’t load this view</b><span>Check the connection and try again.</span><Button variant="outline" onClick={onRetry}>Retry</Button></div>; }
function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) { return <div className="empty-state"><div className="empty-icon"><ClipboardList size={22} /></div><b>{title}</b><span>{detail}</span>{action}</div>; }
function StatusPill({ value }: { value: string }) { const cls = value.toLowerCase().replaceAll(' ', '-'); return <span className={`status-pill status-${cls}`}><i />{value}</span>; }
function TableWrap({ children }: { children: ReactNode }) { return <div className="table-scroll"><table className="data-table">{children}</table></div>; }
function Stat({ label, value, meta, accent, icon: Icon }: { label: string; value: string; meta: string; accent?: boolean; icon: typeof Activity }) {
  return <article className={`stat-card ${accent ? 'stat-accent' : ''}`}><div className="stat-top"><span>{label}</span><Icon size={17} /></div><strong className="display">{value}</strong><small>{meta}</small></article>;
}

function DashboardPage() {
  const q = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey(), staleTime: 0, refetchOnMount: 'always', refetchInterval: 60000 } });
  const data = q.data;
  if (q.isLoading) return <><PageHeading eyebrow="DAILY PULSE" title="Good business, at a glance." detail="Your operation today, without the spreadsheet." /><LoadingRows count={5} /></>;
  if (q.isError || !data) return <ErrorState onRetry={() => q.refetch()} />;
  const months = data.monthly || [];
  const maxRevenue = Math.max(1, ...months.map((x) => x.revenue));
  return <div className="page-enter">
    <PageHeading eyebrow="DAILY PULSE" title="Good business, at a glance." detail="Your operation today, without the spreadsheet." action={<Link href="/invoices/new" className="btn btn-primary" data-testid="link-create-invoice"><Plus size={16} />Create invoice</Link>} />
    <div className="stats-grid stats-grid-with-quantity">
      <Stat label="Revenue" value={omr(data.revenue)} meta="All recorded sales" icon={ChartNoAxesCombined} accent />
      <Stat label="Gross profit" value={omr(data.grossProfit)} meta="Sales less products and delivery" icon={ArrowUpRight} />
      <Stat label="Collected" value={omr(data.paidRevenue)} meta="Paid invoices" icon={CreditCard} />
      <Stat label="To collect" value={omr(data.unpaidTotal)} meta="Unpaid and overdue" icon={Clock3} />
      <Stat label="Total quantity sold" value={qtyLabel(data.unitsSold)} meta="Units · excludes delivery fees" icon={Package} />
    </div>
    <ApprovedDeliveryCosts />
    <MonthlyPerformanceTable months={months} />
    <PendingPayments groups={data.pendingPayments || []} asOfDate={data.asOfDate} />
    <div className="dashboard-grid">
      <section className="panel revenue-panel">
        <div className="panel-heading"><div><span className="eyebrow">MOMENTUM</span><h2 className="display">Revenue & profit</h2></div><span className="period-chip">Recent months</span></div>
        {months.length ? <div className="chart-area">
          <div className="chart-y"><span>{omr(maxRevenue).replace('OMR ', '')}</span><span>{omr(maxRevenue / 2).replace('OMR ', '')}</span><span>0</span></div>
          <div className="bar-chart">{months.map((m, i) => <div className="bar-group" key={m.month} title={`${monthLabel(m.month)}: ${omr(m.revenue)} revenue / ${omr(m.profit)} profit`}>
            <div className="bars"><span className="bar revenue-bar" style={{ height: `${Math.max(5, m.revenue / maxRevenue * 100)}%` }} /><span className="bar profit-bar" style={{ height: `${Math.max(4, m.profit / maxRevenue * 100)}%` }} /></div><small>{shortMonth(m.month)}</small>
          </div>)}</div>
          <div className="chart-legend"><span><i className="legend-revenue" /> Revenue</span><span><i className="legend-profit" /> Profit</span></div>
        </div> : <div className="chart-empty">Monthly performance will appear here as invoices are recorded.</div>}
      </section>
      <section className="panel pulse-panel">
        <div className="panel-heading"><div><span className="eyebrow">OPERATIONS</span><h2 className="display">Stock pulse</h2></div><Link href="/inventory" className="text-link">See stock <ArrowRight size={14} /></Link></div>
        <div className="pulse-list"><div><span className="pulse-icon"><Package size={16} /></span><div><b>{data.productCount}</b><small>Active products</small></div><span className="pulse-trail">Catalog</span></div><div><span className="pulse-icon warm"><Boxes size={16} /></span><div><b>{data.lowStockCount}</b><small>At reorder point</small></div><span className={data.lowStockCount ? 'attention-tag' : 'okay-tag'}>{data.lowStockCount ? 'Attention' : 'All clear'}</span></div><div><span className="pulse-icon green"><ShoppingBag size={16} /></span><div><b>{data.unitsSold}</b><small>Units sold</small></div><span className="pulse-trail">To date</span></div></div>
        <div className="pulse-footer"><span>Invoice activity</span><strong>{data.invoiceCount} total <ArrowUpRight size={14} /></strong></div>
      </section>
    </div>
    <section className="panel recent-panel">
      <div className="panel-heading"><div><span className="eyebrow">LATEST ACTIVITY</span><h2 className="display">Recent invoices</h2></div><Link href="/invoices" className="text-link">All invoices <ArrowRight size={14} /></Link></div>
      {data.recentInvoices?.length ? <><div className="inv-table-desktop"><TableWrap><thead><tr><th>Invoice</th><th>Customer</th><th>Items · qty · unit price</th><th>Date</th><th>Payment</th><th>Delivery</th><th className="align-right">Total</th></tr></thead><tbody>{data.recentInvoices.map((inv) => <tr key={inv.id}><td><Link href={`/invoices/${inv.id}`} className="strong-link mono">{inv.number}</Link></td><td>{inv.customerName}</td><td className="items-cell"><InvoiceLinePreview items={inv.items} invoiceId={inv.id} /></td><td>{dateLabel(inv.date)}</td><td><StatusPill value={inv.paymentStatus} /></td><td><StatusPill value={inv.deliveryStatus} /></td><td className="align-right mono">{omr(inv.total)}</td></tr>)}</tbody></TableWrap></div><InvoiceCards invoices={data.recentInvoices} /></> : <EmptyState title="No invoices yet" detail="Create your first invoice to see business activity here." action={<Link href="/invoices/new" className="btn btn-primary">Create invoice</Link>} />}
    </section>
  </div>;
}

function InvoicesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const params = useMemo(() => ({ ...(search.trim() ? { search: search.trim() } : {}), ...(status !== 'all' ? { status: status as 'paid' | 'unpaid' | 'overdue' } : {}) }), [search, status]);
  const q = useGetInvoices(params);
  return <div className="page-enter">
    <PageHeading eyebrow="SALES RECORD" title="Invoices" detail="Search, track and follow every sale." action={<Link href="/invoices/new" className="btn btn-primary"><Plus size={16} />New invoice</Link>} />
    <section className="panel list-panel">
      <div className="toolbar"><label className="search-control"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer or invoice number" data-testid="input-search-invoices" /><kbd>⌘ K</kbd></label><label className="filter-control"><Filter size={15} /><Select aria-label="Filter payment status" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="select-invoice-status"><option value="all">All payments</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option><option value="overdue">Overdue</option></Select><ChevronDown size={14} /></label><span className="result-count">{q.data?.length ?? 0} records</span></div>
      {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data?.length ? <><div className="inv-table-desktop"><TableWrap><thead><tr><th>Invoice</th><th>Customer</th><th>Items · qty · unit price</th><th>Date</th><th>Payment</th><th>Delivery</th><th className="align-right">Total</th><th /></tr></thead><tbody>{q.data.map((inv) => <tr key={inv.id}><td><Link href={`/invoices/${inv.id}`} className="strong-link mono">{inv.number}</Link></td><td>{inv.customerName}<small className="cell-sub">{inv.customerPhone || 'No phone added'}</small></td><td className="items-cell"><InvoiceLinePreview items={inv.items} invoiceId={inv.id} /></td><td>{dateLabel(inv.date)}</td><td><StatusPill value={inv.paymentStatus} /></td><td><StatusPill value={inv.deliveryStatus} /></td><td className="align-right mono">{omr(inv.total)}</td><td><Link href={`/invoices/${inv.id}`} className="row-action">Open <ArrowRight size={13} /></Link></td></tr>)}</tbody></TableWrap></div><InvoiceCards invoices={q.data} /></> : <EmptyState title="No matching invoices" detail={search || status !== 'all' ? 'Try widening your search or clearing the payment filter.' : 'Invoices you create will be saved here for quick reference.'} action={!search && status === 'all' ? <Link href="/invoices/new" className="btn btn-primary">Create an invoice</Link> : undefined} />}
    </section>
  </div>;
}

function InvoiceCards({ invoices }: { invoices: Invoice[] }) {
  return <div className="inv-cards">{invoices.map((inv) => <Link key={inv.id} href={`/invoices/${inv.id}`} className="inv-card" data-testid={`card-invoice-${inv.id}`}>
    <div className="inv-card-top"><div><b>{inv.customerName}</b><small>{inv.customerPhone || 'No phone added'}</small></div><span className="mono strong-link">{inv.number}</span></div>
    <InvoiceLinePreview items={inv.items} invoiceId={inv.id} />
    <div className="inv-card-foot"><StatusPill value={inv.paymentStatus} /><StatusPill value={inv.deliveryStatus} /><small className="cell-sub">{dateLabel(inv.date)}</small><strong className="mono">{omr(inv.total)}</strong></div>
  </Link>)}</div>;
}

type DraftLine = { id?: number; productId: string; quantity: string; unitPrice: string; purchaseId: number | null };
function NewInvoicePage() {
  return <InvoiceForm />;
}

function InvoiceEditPage() {
  const [, params] = useRoute('/invoices/:id/edit');
  const id = Number(params?.id);
  const q = useGetInvoice(id, { query: { enabled: Number.isFinite(id) && id > 0, queryKey: getGetInvoiceQueryKey(id) } });
  if (q.isLoading) return <LoadingRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  return <InvoiceForm key={id} invoice={q.data} />;
}

function InvoiceForm({ invoice }: { invoice?: Invoice }) {
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const productsQ = useGetProducts();
  const customersQ = useGetCustomers();
  const purchasesQ = useGetPurchases({ query: { queryKey: getGetPurchasesQueryKey(), staleTime: 0, refetchOnMount: 'always' } });
  const allPurchases = purchasesQ.data || [];
  const batchOptions = (productId: string, current: number | null) => allPurchases.filter((p) => p.productId === productId && (p.status === 'Received' || p.id === current));
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const saving = createInvoice.isPending || updateInvoice.isPending;
  const [customerId, setCustomerId] = useState(invoice ? 'initial' : '');
  const [customerName, setCustomerName] = useState(invoice?.customerName ?? '');
  const [phone, setPhone] = useState(invoice?.customerPhone ?? '');
  const [location, setCustomerLocation] = useState(invoice?.customerLocation ?? '');
  const [lines, setLines] = useState<DraftLine[]>(invoice
    ? invoice.items.map((item) => ({ id: item.id, productId: item.productId, quantity: String(item.quantity), unitPrice: String(item.unitPrice), purchaseId: item.purchaseId ?? null }))
    : [{ productId: '', quantity: '1', unitPrice: '', purchaseId: null }]);
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Unpaid' | 'Overdue'>(invoice?.paymentStatus ?? 'Unpaid');
  const [paymentMethod, setPaymentMethod] = useState<'' | 'Cash' | 'Bank Transfer'>(invoice?.paymentMethod ?? '');
  const [deliveryStatus, setDeliveryStatus] = useState<'Pending' | 'Out for Delivery' | 'Delivered'>(invoice?.deliveryStatus ?? 'Pending');
  const [notes, setNotes] = useState(invoice?.notes ?? '');
  const [invoiceDate, setInvoiceDate] = useState(invoice?.date.slice(0, 10) ?? today());
  const [deliveryEnabled, setDeliveryEnabled] = useState(Boolean(invoice && (invoice.deliveryFee > 0 || invoice.chargeDelivery)));
  const [deliveryFee, setDeliveryFee] = useState(String(invoice?.deliveryFee ?? ''));
  const [chargeDelivery, setChargeDelivery] = useState(invoice?.chargeDelivery ?? false);
  const products = productsQ.data || [];
  const activeProducts = products.filter((p) => p.active || invoice?.items.some((item) => item.productId === p.productId));
  const selectedCustomer = (customersQ.data || []).find((c) => String(c.id) === customerId || (customerId === 'initial' && c.name === invoice?.customerName));
  const resolvedName = selectedCustomer?.name || customerName;
  const resolvedPhone = phone;
  const resolvedLocation = location;
  const normalized = lines.map((line) => ({ ...line, product: activeProducts.find((p) => p.productId === line.productId) }));
  const itemSubtotal = normalized.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice || l.product?.price) || 0), 0);
  const deliveryCost = deliveryEnabled ? Number(deliveryFee) || 0 : 0;
  const deliveryCharge = deliveryEnabled && chargeDelivery ? deliveryCost : 0;
  const total = Math.round((itemSubtotal + deliveryCharge + Number.EPSILON) * 1000) / 1000;
  const canSubmit = Boolean(resolvedName.trim() && invoiceDate && (!deliveryEnabled || (deliveryFee.trim() !== '' && Number.isFinite(Number(deliveryFee)) && Number(deliveryFee) >= 0)) && normalized.length && normalized.every((l) => l.product && Number.isFinite(Number(l.quantity)) && Number(l.quantity) > 0 && (!l.unitPrice || (Number.isFinite(Number(l.unitPrice)) && Number(l.unitPrice) >= 0))) && !saving);
  const changeLine = (i: number, patch: Partial<DraftLine>) => setLines((prev) => prev.map((line, idx) => idx === i ? { ...line, ...patch } : line));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const data = {
      customerName: resolvedName.trim(), customerPhone: resolvedPhone || null, customerLocation: resolvedLocation || null,
      paymentStatus, paymentMethod: paymentStatus === 'Paid' ? paymentMethod || null : null, deliveryStatus, notes, date: invoiceDate,
      deliveryFee: deliveryCost, chargeDelivery: deliveryEnabled && chargeDelivery,
      items: normalized.map((l) => ({ ...(l.id ? { id: l.id } : {}), productId: l.product!.productId, purchaseId: l.purchaseId, quantity: Number(l.quantity), ...(l.unitPrice ? { unitPrice: Number(l.unitPrice) } : {}) })),
    };
    const onSuccess = async (saved: Invoice) => {
      qc.setQueryData(getGetInvoiceQueryKey(saved.id), saved);
      await Promise.all([qc.invalidateQueries({ queryKey: getGetInvoicesQueryKey() }), qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }), qc.invalidateQueries({ queryKey: getGetProductsQueryKey() }), qc.invalidateQueries({ queryKey: getGetCustomersQueryKey() }), qc.invalidateQueries({ queryKey: getGetPurchasesQueryKey() })]);
      setLocation(`/invoices/${saved.id}${invoice ? '' : '?created=1'}`);
    };
    if (invoice) updateInvoice.mutate({ id: invoice.id, data }, { onSuccess });
    else createInvoice.mutate({ data }, { onSuccess });
  };
  return <div className="page-enter">
    <PageHeading eyebrow={invoice ? `CORRECT INVOICE / ${invoice.number}` : "SALES RECORD / NEW"} title={invoice ? "Edit invoice" : "Build an invoice."} detail={invoice ? "Correct the details below. Changes are applied only when you save." : "A quick entry now. A clean record whenever you need it."} action={<Link href={invoice ? `/invoices/${invoice.id}` : "/invoices"} className="btn btn-outline">Cancel</Link>} />
    {productsQ.isLoading ? <LoadingRows count={4} /> : productsQ.isError ? <ErrorState onRetry={() => productsQ.refetch()} /> :
    <form className="invoice-layout" onSubmit={submit}>
      <div className="invoice-form-column">
        <section className="panel form-panel">
          <div className="section-title"><span className="section-index">01</span><div><h2 className="display">Customer</h2><p>Who is this order for?</p></div></div>
          <div className="field-grid">
            <Field label="Invoice date"><Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} required data-testid="input-invoice-date" /></Field>
            <CustomerPicker customers={customersQ.data} isLoading={customersQ.isLoading} isError={customersQ.isError} onRetry={() => customersQ.refetch()} selected={selectedCustomer} typedName={customerName}
              onSelect={(selected) => { setCustomerId(String(selected.id)); setCustomerName(selected.name); setPhone(selected.phone ?? ''); setCustomerLocation(selected.location ?? ''); }}
              onNewCustomer={() => { setCustomerId(''); setCustomerName(''); setPhone(''); setCustomerLocation(''); }} />
            {!selectedCustomer && <Field label="Customer name"><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Full name or business" required data-testid="input-customer-name" /></Field>}
            <Field label="Phone number"><Input value={resolvedPhone || ''} onChange={(e) => setPhone(e.target.value)} placeholder="+968 ..." data-testid="input-customer-phone" /></Field>
            <Field label="Delivery location"><Input value={resolvedLocation || ''} onChange={(e) => setCustomerLocation(e.target.value)} placeholder="Area, city" data-testid="input-customer-location" /></Field>
          </div>
        </section>
        <section className="panel form-panel">
          <div className="section-title"><span className="section-index">02</span><div><h2 className="display">Order items</h2><p>Prices are pre-filled from your product list.</p></div><span className="section-trail">{normalized.filter((l) => l.product).length} items</span></div>
          <div className="line-head"><span>Product</span><span>Qty</span><span>Unit price</span><span>Total</span><span /></div>
          <div className="line-list">{lines.map((line, i) => {
            const product = activeProducts.find((p) => p.productId === line.productId);
            const lineTotal = (Number(line.quantity) || 0) * (Number(line.unitPrice || product?.price) || 0);
            return <div className="invoice-line" key={i}>
              <Select value={line.productId} onChange={(e) => { const p = activeProducts.find((x) => x.productId === e.target.value); changeLine(i, { productId: e.target.value, unitPrice: p ? String(p.price) : '', purchaseId: null }); }} aria-label="Choose product" data-testid={`select-product-${i}`}><option value="">Choose a product</option>{activeProducts.map((p) => <option key={p.id} value={p.productId}>{p.name} · {p.stock} {p.unitType} left</option>)}</Select>
              <Input type="number" min="0.01" step="any" value={line.quantity} onChange={(e) => changeLine(i, { quantity: e.target.value })} aria-label="Quantity" data-testid={`input-quantity-${i}`} />
              <Input type="number" min="0" step="0.001" value={line.unitPrice} onChange={(e) => changeLine(i, { unitPrice: e.target.value })} aria-label="Unit price OMR" data-testid={`input-unit-price-${i}`} />
              <strong className="line-total mono">{omr(lineTotal).replace('OMR ', '')}</strong>
              {line.productId && (() => { const opts = batchOptions(line.productId, line.purchaseId); const chosen = allPurchases.find((p) => p.id === line.purchaseId); const original = invoice?.items.find((it) => it.id === line.id); const keepsHistorical = Boolean(original && original.productId === line.productId);
                return <div className="batch-source" data-testid={`batch-source-${i}`}>
                  <Select value={line.purchaseId == null ? '' : String(line.purchaseId)} onChange={(e) => changeLine(i, { purchaseId: e.target.value ? Number(e.target.value) : null })} aria-label="Source purchase batch" data-testid={`select-batch-${i}`} disabled={purchasesQ.isLoading}>
                    <option value="">{purchasesQ.isLoading ? 'Loading batches…' : 'Unassigned (no batch)'}</option>
                    {opts.map((p) => <option key={p.id} value={p.id}>{batchLabel(p)} · {p.remainingQuantity ?? p.quantity} left{p.status !== 'Received' ? ` · ${p.status}` : ''}</option>)}
                  </Select>
                  <small>{keepsHistorical ? `Saved cost stays at OMR ${original!.unitCost.toFixed(3)} per unit.` : chosen ? `Estimated cost OMR ${landedUnit(chosen).toFixed(3)} per unit from ${chosen.number} (${monthLabel(batchMonthOf(chosen))}).` : 'Uses current product cost. Split across lines to draw from several batches.'}</small>
                </div>; })()}
              <button type="button" className="icon-btn remove-line" onClick={() => setLines((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev)} aria-label="Remove item"><Minus size={15} /></button>
            </div>;
          })}</div>
          <Button variant="subtle" onClick={() => setLines((prev) => [...prev, { productId: '', quantity: '1', unitPrice: '', purchaseId: null }])}><Plus size={15} />Add another item</Button>
        </section>
        <DeliveryFeeFields enabled={deliveryEnabled} fee={deliveryFee} charged={chargeDelivery} onEnabledChange={setDeliveryEnabled} onFeeChange={setDeliveryFee} onChargedChange={setChargeDelivery} />
        <section className="panel form-panel">
          <div className="section-title"><span className="section-index">04</span><div><h2 className="display">Fulfilment & payment</h2><p>Set the starting status for this invoice.</p></div></div>
          <div className="field-grid">
            <Field label="Payment status"><Select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as typeof paymentStatus)}><option>Unpaid</option><option>Paid</option><option>Overdue</option></Select></Field>
            {paymentStatus === 'Paid' && <Field label="Payment method"><Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} data-testid="select-new-payment-method"><option value="">Not specified</option><option>Cash</option><option>Bank Transfer</option></Select></Field>}
            <Field label="Delivery status"><Select value={deliveryStatus} onChange={(e) => setDeliveryStatus(e.target.value as typeof deliveryStatus)}><option>Pending</option><option>Out for Delivery</option><option>Delivered</option></Select></Field>
            <Field label="Order notes"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="control textarea" placeholder="Optional details for your records" /></Field>
          </div>
        </section>
      </div>
      <aside className="panel invoice-summary">
        <div className="summary-top"><span className="eyebrow">INVOICE SUMMARY</span><span className="summary-date">{dateLabel(invoiceDate)}</span></div>
        <div className="summary-party"><span>Bill to</span><strong>{resolvedName || 'Customer name'}</strong><small>{resolvedPhone || 'Phone number'}{resolvedLocation ? ` · ${resolvedLocation}` : ''}</small></div>
        <div className="summary-mini-lines">{normalized.filter((l) => l.product).map((l, i) => <div key={i}><span>{l.product?.name} × {l.quantity || 0}</span><b className="mono">{omr((Number(l.quantity) || 0) * Number(l.unitPrice || l.product?.price)).replace('OMR ', '')}</b></div>)}</div>
        {deliveryEnabled && <div className="delivery-summary"><div><span>Items subtotal</span><b className="mono">{omr(itemSubtotal)}</b></div><div><span>Delivery charged</span><b className="mono">{omr(deliveryCharge)}</b></div>{!chargeDelivery && <small>We absorb the delivery cost of OMR {deliveryCost.toFixed(3)}.</small>}</div>}
        <div className="summary-total"><span>Total due</span><strong className="display">{omr(total)}</strong></div>
        <div className="summary-foot"><span><Check size={14} />{invoice?.affectsStock === false ? 'Historical sale — current stock is unchanged' : 'Stock is updated when saved'}</span><span>Prices shown in OMR</span></div>
        {(createInvoice.isError || updateInvoice.isError) && <p className="form-error" role="alert">Could not save invoice. Please review the details and retry.</p>}
        <Button type="submit" disabled={!canSubmit} className="submit-invoice">{saving ? 'Saving invoice…' : invoice ? 'Save changes' : 'Save invoice'}<ArrowRight size={16} /></Button>
      </aside>
    </form>}
  </div>;
}

function InvoiceDetailPage() {
  const [, params] = useRoute('/invoices/:id');
  const id = Number(params?.id);
  const search = useSearch();
  const justCreated = new URLSearchParams(search).get('created') === '1';
  useEffect(() => { if (justCreated) window.scrollTo(0, 0); }, [id, justCreated]);
  const q = useGetInvoice(id, { query: { enabled: Number.isFinite(id) && id > 0, queryKey: getGetInvoiceQueryKey(id) } });
  const qc = useQueryClient();
  const update = useUpdateInvoice();
  const [dateSaved, setDateSaved] = useState(false);
  const invoice = q.data;
  const receiptRef = useRef<HTMLElement>(null);
  const pdf = useInvoicePdf(receiptRef, invoice);
  if (q.isLoading) return <><PageHeading eyebrow="SALES RECORD" title="Invoice details" /><LoadingRows /></>;
  if (q.isError || !invoice) return <ErrorState onRetry={() => q.refetch()} />;
  const refreshInvoice = () => Promise.all([
    qc.invalidateQueries({ queryKey: getGetInvoiceQueryKey(id) }),
    qc.invalidateQueries({ queryKey: getGetInvoicesQueryKey() }),
    qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }),
  ]);
  const setStatus = (key: 'paymentStatus' | 'deliveryStatus', value: string) => {
    const data = key === 'paymentStatus'
      ? { paymentStatus: value as 'Paid' | 'Unpaid' | 'Overdue' }
      : { deliveryStatus: value as 'Pending' | 'Out for Delivery' | 'Delivered' };
    update.mutate({ id, data }, { onSuccess: refreshInvoice });
  };
  return <div className="page-enter">
    <PageHeading eyebrow={`SALES RECORD / ${invoice.number}`} title="Invoice details" detail={`${dateLabel(invoice.date)} · ${invoice.items.length} line${invoice.items.length === 1 ? '' : 's'}`} action={<div className="heading-actions"><Link href={`/invoices/${id}/edit`} className="btn btn-outline">Edit invoice</Link><Button variant="outline" onClick={() => window.print()}><Printer size={15} />Print</Button><Button variant="outline" onClick={pdf.download} disabled={!pdf.ready || update.isPending}><FileText size={15} />{!pdf.ready && !pdf.error ? 'Preparing PDF…' : 'Download PDF'}</Button><Button onClick={() => void pdf.share()} disabled={!pdf.ready || pdf.sharing || update.isPending}><Share2 size={15} />{pdf.sharing ? 'Sharing…' : 'Share PDF'}</Button></div>} />
    {justCreated && <section className="saved-invoice-share no-print" aria-label="Share saved invoice" data-testid="invoice-saved-share">
      <div className="saved-invoice-message"><span className="saved-invoice-check"><Check size={21} /></span><div><h2 role="status">Invoice {invoice.number} saved</h2><p>{!pdf.ready && !pdf.error ? 'Preparing your PDF for sharing…' : `Share the invoice PDF with ${invoice.customerName}.`}</p></div></div>
      <div className="saved-invoice-actions"><Button onClick={() => void pdf.share()} disabled={!pdf.ready || pdf.sharing || update.isPending}><Share2 size={17} />{pdf.sharing ? 'Sharing…' : 'Share PDF'}</Button><Button variant="outline" onClick={pdf.download} disabled={!pdf.ready || update.isPending}><FileText size={16} />Download PDF</Button><Link href={`/invoices/${id}`} replace className="icon-btn" aria-label="Dismiss saved invoice message"><X size={17} /></Link></div>
    </section>}
    {pdf.error && <div className="pdf-feedback no-print" role="alert"><span>{pdf.error}</span><Button variant="outline" onClick={pdf.retry}>Retry PDF</Button></div>}
    {pdf.message && <p className="pdf-feedback no-print" role="status">{pdf.message}</p>}
    <div className="detail-layout">
      <section className="panel invoice-receipt print-area" ref={receiptRef}>
         <div className="receipt-brand"><div className="brand-mark light"><span /><span /><span /></div><div><b>{invoiceCompany.brand}</b><small>{invoiceCompany.tagline}</small><div className="receipt-company"><strong>{invoiceCompany.legalName}</strong><span>{invoiceCompany.address}</span><span>{invoiceCompany.registration}</span><span>{invoiceCompany.phone}</span></div></div><span className="receipt-tag">INVOICE</span></div>
        <div className="receipt-meta"><div><small>INVOICE NUMBER</small><strong className="mono">{invoice.number}</strong></div><div><small>DATE ISSUED</small><strong>{dateLabel(invoice.date)}</strong></div><div><small>CURRENCY</small><strong>{invoice.currency || 'OMR'}</strong></div></div>
        <div className="receipt-customer"><span className="eyebrow">BILLED TO</span><strong>{invoice.customerName}</strong><small>{invoice.customerPhone || '—'}{invoice.customerLocation ? ` · ${invoice.customerLocation}` : ''}</small></div>
        <div className="receipt-payment"><span className="eyebrow">PAYMENT</span><strong>{invoicePaymentLabel(invoice.paymentStatus, invoice.paymentMethod)}</strong></div>
        <TableWrap><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th className="align-right">Amount</th></tr></thead><tbody>{invoice.items.map((item) => <tr key={item.id}><td><b>{item.productName}</b><small className="cell-sub">{item.productId}</small></td><td className="mono">{item.quantity} {item.unitType}</td><td className="mono">{omr(item.unitPrice).replace('OMR ', '')}</td><td className="align-right mono">{omr(item.lineTotal)}</td></tr>)}</tbody></TableWrap>
        {(invoice.deliveryFee > 0 || invoice.chargeDelivery) && <div className="receipt-delivery"><div><span>Items subtotal</span><strong className="mono">{omr(invoice.total - (invoice.chargeDelivery ? invoice.deliveryFee : 0))}</strong></div><div><span>Delivery fee</span><strong className="mono">{invoice.chargeDelivery ? `OMR ${invoice.deliveryFee.toFixed(3)}` : 'Included (no charge)'}</strong></div></div>}
          <div className="receipt-bottom"><div className="receipt-notes"><small>NOTES</small><span>{invoice.notes || 'Thank you for your business.'}</span></div><div className="receipt-grand"><span>Invoice total</span><strong className="display">{omr(invoice.total)}</strong></div></div>
        <section className="receipt-payment-options" aria-label="Payment instructions">
          <span className="eyebrow">PAYMENT OPTIONS</span>
          <dl>
            <div><dt>Bank transfer by mobile number</dt><dd className="mono">{invoiceCompany.paymentMobile}</dd></div>
            <div><dt>{invoiceCompany.bankName} · Account number</dt><dd className="mono">{invoiceCompany.bankAccount}</dd></div>
          </dl>
        </section>
        <div className="receipt-thanks">{invoiceCompany.footer}</div>
      </section>
      <aside className="detail-side">
        <section className="panel status-panel"><div className="panel-heading"><div><span className="eyebrow">WORKFLOW</span><h2 className="display">Invoice status</h2></div><Activity size={17} /></div>
          <form key={`${id}-${invoice.date}`} onSubmit={(e) => {
            e.preventDefault();
            const date = String(new FormData(e.currentTarget).get('date'));
            setDateSaved(false);
            update.mutate({ id, data: { date } }, { onSuccess: async () => { await refreshInvoice(); setDateSaved(true); } });
          }}>
            <Field label="Invoice date"><Input type="date" name="date" defaultValue={invoice.date.slice(0, 10)} required disabled={update.isPending} onChange={() => setDateSaved(false)} data-testid="input-edit-invoice-date" /></Field>
            <Button type="submit" variant="outline" disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save date'}</Button>
            {dateSaved && <p role="status">Invoice date saved.</p>}
          </form>
          <Field label="Payment"><Select value={invoice.paymentStatus} disabled={update.isPending} onChange={(e) => setStatus('paymentStatus', e.target.value)} data-testid="select-payment-status"><option>Unpaid</option><option>Paid</option><option>Overdue</option></Select></Field>
          {invoice.paymentStatus === 'Paid' && <Field label="Payment method"><Select value={invoice.paymentMethod || ''} disabled={update.isPending} onChange={(e) => update.mutate({ id, data: { paymentMethod: (e.target.value || null) as 'Cash' | 'Bank Transfer' | null } }, { onSuccess: refreshInvoice })} data-testid="select-payment-method"><option value="">Not specified</option><option>Cash</option><option>Bank Transfer</option></Select></Field>}
          <Field label="Delivery"><Select value={invoice.deliveryStatus} disabled={update.isPending} onChange={(e) => setStatus('deliveryStatus', e.target.value)} data-testid="select-delivery-status"><option>Pending</option><option>Out for Delivery</option><option>Delivered</option></Select></Field>
          {update.isError && <p className="form-error">Status update did not save. Try again.</p>}
          <div className="status-current"><span>Current state</span><div><StatusPill value={invoice.paymentStatus} /><StatusPill value={invoice.deliveryStatus} /></div></div>
        </section>
        <section className="panel value-panel"><span className="eyebrow">SALE BREAKDOWN</span><div><span>Revenue</span><b className="mono">{omr(invoice.total)}</b></div><div><span>Product cost</span><b className="mono">{omr(invoice.cost - invoice.deliveryFee)}</b></div><div><span>Delivery cost</span><b className="mono">OMR {invoice.deliveryFee.toFixed(3)}</b></div><div><span>Delivery paid by</span><b>{invoice.deliveryFee === 0 ? 'No fee' : invoice.chargeDelivery ? 'Customer' : 'Our business'}</b></div><div><span>Total cost</span><b className="mono">{omr(invoice.cost)}</b></div><div className="value-profit"><span>Gross profit</span><b className="mono">{omr(invoice.profit)}</b></div></section>
        <InvoiceBatchSources invoice={invoice} />
        <InvoiceDeleteControl invoice={invoice} />
        <Link href="/invoices" className="back-link">← Back to invoices</Link>
      </aside>
    </div>
  </div>;
}

function InvoiceBatchSources({ invoice }: { invoice: Invoice }) {
  const q = useGetPurchases({ query: { queryKey: getGetPurchasesQueryKey(), staleTime: 0 } });
  return <section className="panel value-panel no-print" data-testid="panel-batch-sources"><span className="eyebrow">BATCH SOURCE · INTERNAL</span>
    {invoice.items.map((item) => { const p = q.data?.find((x) => x.id === item.purchaseId); return <div key={item.id}><span>{item.productName} × {item.quantity}</span><b className="mono">{item.purchaseId == null ? 'Unassigned' : p ? `${p.number} · ${monthLabel(batchMonthOf(p))}` : `Batch #${item.purchaseId}`}</b></div>; })}
    <small className="field-hint">Not shown on the customer receipt or PDF.</small>
  </section>;
}

function InventoryPage() {
  const q = useGetProducts();
  const qc = useQueryClient();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const adjust = useAdjustInventory();
  const [showProduct, setShowProduct] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [adjustTarget, setAdjustTarget] = useState('');
  const [search, setSearch] = useState('');
  const products = q.data || [];
  const visible = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()) || p.productId.toLowerCase().includes(search.toLowerCase()));
  const [productForm, setProductForm] = useState({ productId: '', name: '', unitType: 'kg', cost: '', price: '', stock: '', reorderPoint: '' });
  const [adjustForm, setAdjustForm] = useState({ quantityChange: '', reason: '' });
  const refresh = async () => Promise.all([qc.invalidateQueries({ queryKey: getGetProductsQueryKey() }), qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() })]);
  const submitProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const resetForm = () => {
      setShowProduct(false);
      setEditingProductId(null);
      setProductForm({ productId: '', name: '', unitType: 'kg', cost: '', price: '', stock: '', reorderPoint: '' });
    };
    if (editingProductId !== null) {
      update.mutate({ id: editingProductId, data: { name: productForm.name, unitType: productForm.unitType, cost: Number(productForm.cost), price: Number(productForm.price), reorderPoint: Number(productForm.reorderPoint) } }, { onSuccess: async () => { await refresh(); resetForm(); } });
      return;
    }
    create.mutate({ data: { ...productForm, cost: Number(productForm.cost), price: Number(productForm.price), stock: Number(productForm.stock), reorderPoint: Number(productForm.reorderPoint) } }, { onSuccess: async () => { await refresh(); resetForm(); } });
  };
  const submitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    adjust.mutate({ data: { productId: adjustTarget, quantityChange: Number(adjustForm.quantityChange), reason: adjustForm.reason } }, { onSuccess: async () => { await refresh(); setAdjustTarget(''); setAdjustForm({ quantityChange: '', reason: '' }); } });
  };
  return <div className="page-enter">
    <PageHeading eyebrow="STOCK CONTROL" title="Inventory" detail="Current stock, pricing and reorder points." action={<Button onClick={() => { setEditingProductId(null); setProductForm({ productId: '', name: '', unitType: 'kg', cost: '', price: '', stock: '', reorderPoint: '' }); setShowProduct((v) => !v); }}><Plus size={16} />Add product</Button>} />
    <div className="inventory-summary">{[
      { label: 'Catalog items', n: products.length, tone: 'berry' },
      { label: 'Active', n: products.filter((p) => p.active).length, tone: 'green' },
      { label: 'Need attention', n: products.filter((p) => p.stock <= p.reorderPoint).length, tone: 'amber' },
    ].map((x) => <div key={x.label}><span className={`inventory-dot ${x.tone}`} /><span>{x.label}</span><b>{x.n}</b></div>)}</div>
    {showProduct && <section className="panel inline-form-panel"><div className="panel-heading"><div><span className="eyebrow">CATALOG</span><h2 className="display">{editingProductId === null ? 'Add a product' : 'Edit product'}</h2></div><button className="icon-btn" onClick={() => { setShowProduct(false); setEditingProductId(null); }} aria-label="Close product form"><X size={17} /></button></div>
      <form className="product-form" onSubmit={submitProduct}>{[
        ['Product ID', 'productId', 'AC-001'], ['Product name', 'name', 'Frozen berry blend'], ['Unit', 'unitType', 'kg'], ['Unit cost (OMR)', 'cost', '0.000'], ['Sell price (OMR)', 'price', '0.000'], ['Opening stock', 'stock', '0'], ['Reorder at', 'reorderPoint', '0'],
      ].filter(([, key]) => editingProductId === null || (key !== 'productId' && key !== 'stock')).map(([label, key, placeholder]) => <Field key={key} label={label}><Input value={productForm[key as keyof typeof productForm]} onChange={(e) => setProductForm((f) => ({ ...f, [key]: e.target.value }))} placeholder={placeholder} required data-testid={`input-product-${key}`} /></Field>)}<Button type="submit" disabled={create.isPending || update.isPending}>{create.isPending || update.isPending ? 'Saving…' : editingProductId === null ? 'Save product' : 'Update product'}</Button></form>{(create.isError || update.isError) && <p className="form-error">Product could not be saved. Check the product details and retry.</p>}
    </section>}
    <section className="panel list-panel">
      <div className="toolbar"><label className="search-control"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a product" data-testid="input-search-products" /></label><span className="result-count">{visible.length} products</span></div>
      {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : visible.length ? <TableWrap><thead><tr><th>Product</th><th>Stock on hand</th><th>Cost</th><th>Sell price</th><th>Margin</th><th>Reorder point</th><th>Catalog</th><th /></tr></thead><tbody>{visible.map((p) => {
        const low = p.stock <= p.reorderPoint;
         return <tr key={p.id}><td><strong>{p.name}</strong><small className="cell-sub mono">{p.productId} · {p.unitType}</small></td><td><span className={`stock-value ${low ? 'stock-low' : ''}`}>{p.stock} <small>{p.unitType}</small></span>{low && <small className="cell-alert">Reorder soon</small>}</td><td className="mono">{omr(p.cost)}</td><td className="mono">{omr(p.price)}</td><td className="mono">{omr(p.price - p.cost)}</td><td>{p.reorderPoint} {p.unitType}</td><td><StatusPill value={p.active ? 'Active' : 'Inactive'} /></td><td className="table-actions"><button className="row-action" onClick={() => { setEditingProductId(p.id); setProductForm({ productId: p.productId, name: p.name, unitType: p.unitType, cost: String(p.cost), price: String(p.price), stock: String(p.stock), reorderPoint: String(p.reorderPoint) }); setShowProduct(true); }}>Edit</button><button className="row-action" onClick={() => { setAdjustTarget(p.productId); setAdjustForm({ quantityChange: '', reason: '' }); }}>Adjust stock</button><button className="row-action" onClick={() => update.mutate({ id: p.id, data: { active: !p.active } }, { onSuccess: refresh })}>{p.active ? 'Pause' : 'Activate'}</button></td></tr>;
      })}</tbody></TableWrap> : <EmptyState title="No products found" detail={search ? 'Try a different product name or ID.' : 'Add your catalog to track actual stock and margins.'} action={!search ? <Button onClick={() => setShowProduct(true)}><Plus size={15} />Add product</Button> : undefined} />}
    </section>
    {adjustTarget && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setAdjustTarget(''); }}><section className="modal panel" role="dialog" aria-modal="true"><div className="panel-heading"><div><span className="eyebrow">STOCK CORRECTION</span><h2 className="display">Adjust quantity</h2><p>{products.find((p) => p.productId === adjustTarget)?.name}</p></div><button className="icon-btn" onClick={() => setAdjustTarget('')} aria-label="Close"><X size={17} /></button></div><form onSubmit={submitAdjustment} className="modal-form"><Field label="Change quantity" hint="Use a negative value to remove stock"><Input type="number" step="any" value={adjustForm.quantityChange} onChange={(e) => setAdjustForm((f) => ({ ...f, quantityChange: e.target.value }))} required placeholder="e.g. 12 or -2" data-testid="input-adjustment-quantity" /></Field><Field label="Reason"><Input value={adjustForm.reason} onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))} required placeholder="Count correction, damaged stock…" data-testid="input-adjustment-reason" /></Field>{adjust.isError && <p className="form-error">Could not adjust stock. Please retry.</p>}<div className="modal-actions"><Button variant="outline" onClick={() => setAdjustTarget('')}>Cancel</Button><Button type="submit" disabled={adjust.isPending}>{adjust.isPending ? 'Saving…' : 'Save correction'}</Button></div></form></section></div>}
  </div>;
}

function CustomersPage() {
  const q = useGetCustomers();
  const qc = useQueryClient();
  const create = useCreateCustomer();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', location: '' });
  const customers = q.data || [];
  const filtered = customers.filter((c) => `${c.name} ${c.phone || ''} ${c.location || ''}`.toLowerCase().includes(search.toLowerCase()));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({ data: { name: form.name.trim(), phone: form.phone || null, location: form.location || null } }, { onSuccess: async () => { await qc.invalidateQueries({ queryKey: getGetCustomersQueryKey() }); setForm({ name: '', phone: '', location: '' }); setAdding(false); } });
  };
  return <div className="page-enter">
    <PageHeading eyebrow="RELATIONSHIPS" title="Customers" detail="A useful history of the people and businesses you serve." action={<Button onClick={() => setAdding((v) => !v)}><Plus size={16} />Add customer</Button>} />
    <div className="customer-kpis"><div><span>Customer relationships</span><strong>{customers.length}</strong></div><div><span>Returning customers</span><strong>{customers.filter((c) => c.invoiceCount > 1).length}</strong></div><div><span>Total customer sales</span><strong>{omr(customers.reduce((sum, c) => sum + c.totalSpent, 0))}</strong></div></div>
    {adding && <section className="panel inline-form-panel"><div className="panel-heading"><div><span className="eyebrow">NEW RELATIONSHIP</span><h2 className="display">Add a customer</h2></div><button className="icon-btn" onClick={() => setAdding(false)} aria-label="Close customer form"><X size={17} /></button></div><form onSubmit={submit} className="customer-form"><Field label="Name"><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required placeholder="Customer or business name" data-testid="input-new-customer-name" /></Field><Field label="Phone"><Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+968 ..." /></Field><Field label="Location"><Input value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder="Area, city" /></Field><Button type="submit" disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Save customer'}</Button></form>{create.isError && <p className="form-error">Customer could not be saved. Try again.</p>}</section>}
    <section className="panel list-panel"><div className="toolbar"><label className="search-control"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or location" data-testid="input-search-customers" /></label><span className="result-count">{filtered.length} customers</span></div>
      {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : filtered.length ? <TableWrap><thead><tr><th>Customer</th><th>Location</th><th>Invoices</th><th>Lifetime sales</th><th>Average order</th></tr></thead><tbody>{filtered.map((c) => <tr key={c.id}><td><div className="customer-cell"><span className="customer-initials">{c.name.trim().split(/\s+/).slice(0, 2).map((n) => n[0]).join('').toUpperCase()}</span><div><strong>{c.name}</strong><small className="cell-sub">{c.phone || 'No phone on file'}</small></div></div></td><td>{c.location ? <span className="location-text"><MapPin size={13} />{c.location}</span> : '—'}</td><td className="mono">{c.invoiceCount}</td><td className="mono">{omr(c.totalSpent)}</td><td className="mono">{omr(c.invoiceCount ? c.totalSpent / c.invoiceCount : 0)}</td></tr>)}</tbody></TableWrap> : <EmptyState title="No customers found" detail={search ? 'Try another search.' : 'Customers are saved automatically from invoices, or add one here.'} action={!search ? <Button onClick={() => setAdding(true)}><Plus size={15} />Add a customer</Button> : undefined} />}</section>
  </div>;
}

function PurchasesPage() {
  const q = useGetPurchases({ query: { queryKey: getGetPurchasesQueryKey(), staleTime: 0, refetchOnMount: 'always' } });
  const productsQ = useGetProducts();
  const qc = useQueryClient();
  const create = useCreatePurchase();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const emptyForm = () => ({ productId: '', supplier: '', supplierReference: '', date: today(), batchMonth: today().slice(0, 7), quantity: '', unitCost: '', shippingCost: '0', status: 'Received' as 'Pending' | 'In Transit' | 'Received' });
  const [form, setForm] = useState(emptyForm);
  const purchases = q.data || [];
  const filtered = purchases.filter((p) => `${p.number} ${p.productName} ${p.supplier || ''} ${p.supplierReference || ''} ${batchMonthOf(p)}`.toLowerCase().includes(search.toLowerCase()));
  const totalSpend = purchases.reduce((sum, p) => sum + p.totalCost, 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({ data: { productId: form.productId, supplier: form.supplier, ...(form.supplierReference.trim() ? { supplierReference: form.supplierReference.trim() } : {}), ...(form.date ? { date: form.date } : {}), ...(form.batchMonth ? { batchMonth: form.batchMonth } : {}), quantity: Number(form.quantity), unitCost: Number(form.unitCost), shippingCost: Number(form.shippingCost), status: form.status } }, { onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: getGetPurchasesQueryKey() }), qc.invalidateQueries({ queryKey: getGetProductsQueryKey() }), qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() })]); setAdding(false); setForm(emptyForm()); } });
  };
  return <div className="page-enter">
    <PageHeading eyebrow="SUPPLY & STOCK" title="Purchases" detail="Record incoming stock and supplier costs." action={<Button onClick={() => setAdding((v) => !v)}><Plus size={16} />Record purchase</Button>} />
    <div className="purchase-kpis"><div><span>Recorded purchases</span><strong>{purchases.length}</strong></div><div><span>Purchase spend</span><strong>{omr(totalSpend)}</strong></div><div><span>Awaiting receipt</span><strong>{purchases.filter((p) => p.status !== 'Received').length}</strong></div></div>
    {adding && <section className="panel inline-form-panel"><div className="panel-heading"><div><span className="eyebrow">SUPPLY RECORD</span><h2 className="display">Record a purchase</h2><p>Received purchases update the stock ledger.</p></div><button className="icon-btn" onClick={() => setAdding(false)} aria-label="Close purchase form"><X size={17} /></button></div><form onSubmit={submit} className="purchase-form">
      <Field label="Product"><Select value={form.productId} onChange={(e) => { const product = productsQ.data?.find((p) => p.productId === e.target.value); setForm((f) => ({ ...f, productId: e.target.value, unitCost: product ? String(product.cost) : f.unitCost })); }} required data-testid="select-purchase-product"><option value="">Select product</option>{(productsQ.data || []).filter((p) => p.active).map((p) => <option key={p.id} value={p.productId}>{p.name} · {p.stock} {p.unitType} on hand</option>)}</Select></Field>
      <Field label="Supplier"><Input value={form.supplier} onChange={(e) => setForm((f) => ({ ...f, supplier: e.target.value }))} placeholder="Supplier name" /></Field>
      <Field label="Supplier bill reference"><Input value={form.supplierReference} onChange={(e) => setForm((f) => ({ ...f, supplierReference: e.target.value }))} placeholder="Bill or invoice no." data-testid="input-purchase-reference" /></Field>
      <Field label="Purchase date"><Input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, batchMonth: f.batchMonth === f.date.slice(0, 7) ? e.target.value.slice(0, 7) : f.batchMonth }))} data-testid="input-purchase-date" /></Field>
      <Field label="Batch month" hint="Bill payable on the 1st of the next month"><Input type="month" value={form.batchMonth} onChange={(e) => setForm((f) => ({ ...f, batchMonth: e.target.value }))} data-testid="input-purchase-batch-month" /></Field>
      <Field label="Quantity"><Input type="number" min="0.01" step="any" value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} required placeholder="0" /></Field>
      <Field label="Unit cost (OMR)"><Input type="number" min="0" step="0.001" value={form.unitCost} onChange={(e) => setForm((f) => ({ ...f, unitCost: e.target.value }))} required placeholder="0.000" /></Field>
      <Field label="Shipping cost (OMR)"><Input type="number" min="0" step="0.001" value={form.shippingCost} onChange={(e) => setForm((f) => ({ ...f, shippingCost: e.target.value }))} /></Field>
      <Field label="Status"><Select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as typeof f.status }))}><option>Received</option><option>In Transit</option><option>Pending</option></Select></Field>
      <div className="purchase-total"><span>Purchase total</span><b className="mono">{omr(Number(form.quantity || 0) * Number(form.unitCost || 0) + Number(form.shippingCost || 0))}</b></div>
      <Button type="submit" disabled={create.isPending || !form.productId}>{create.isPending ? 'Saving…' : 'Save purchase'}</Button></form>{create.isError && <p className="form-error">Purchase could not be saved. Check the values and retry.</p>}</section>}
    {!q.isLoading && !q.isError && <SupplierStatement purchases={purchases} />}
    <section className="panel list-panel"><div className="toolbar"><label className="search-control"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, supplier, bill ref or month" data-testid="input-search-purchases" /></label><span className="result-count">{filtered.length} records</span></div>
      {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : filtered.length ? <TableWrap><thead><tr><th>Batch</th><th>Product</th><th>Supplier · bill ref</th><th>Date</th><th>Batch month</th><th className="align-right">Qty</th><th className="align-right">Sold</th><th className="align-right">Unallocated</th><th>Status</th><th className="align-right">Full bill</th></tr></thead><tbody>{filtered.map((p) => <tr key={p.id}><td className="mono strong-text">{p.number}</td><td><strong>{p.productName}</strong><small className="cell-sub mono">{p.productId}</small></td><td>{p.supplier || '—'}<small className="cell-sub mono">{p.supplierReference || 'No bill ref'}</small></td><td>{dateLabel(p.date)}</td><td>{monthLabel(batchMonthOf(p))}</td><td className="align-right mono">{p.quantity}</td><td className="align-right mono">{p.soldQuantity ?? 0}{p.sales?.length ? <small className="cell-sub">{p.sales.length} invoice{p.sales.length === 1 ? '' : 's'}</small> : null}</td><td className="align-right mono">{p.remainingQuantity ?? p.quantity}</td><td><StatusPill value={p.status} /></td><td className="align-right mono">{omr(p.totalCost)}</td></tr>)}</tbody></TableWrap> : <EmptyState title="No purchases recorded" detail={search ? 'Try a different search.' : 'Record incoming stock to keep your on-hand quantities accurate.'} action={!search ? <Button onClick={() => setAdding(true)}><Plus size={15} />Record a purchase</Button> : undefined} />}</section>
  </div>;
}

export default App;
