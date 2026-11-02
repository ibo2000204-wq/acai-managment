import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type Invoice, getInvoice, useGetInvoices, useUpdateInvoice,
  getGetInvoiceQueryKey, getGetInvoicesQueryKey, getGetDashboardQueryKey, getGetCustomersQueryKey,
} from "@workspace/api-client-react";
import { isApprovedDeliveryOrder, pendingApprovedDeliveryCosts } from "@/lib/approved-delivery-costs";
import {
  AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel,
} from "@/components/ui/alert-dialog";

export function ApprovedDeliveryCosts() {
  const q = useGetInvoices();
  const update = useUpdateInvoice();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const pending = pendingApprovedDeliveryCosts(q.data ?? []);

  async function apply() {
    if (applying) return;
    setApplying(true);
    setError("");
    try {
      for (const invoice of pending) {
        const latest = await getInvoice(invoice.id);
        if (!isApprovedDeliveryOrder(latest)) throw new Error("An invoice changed. Review it before retrying.");
        if (latest.deliveryFee === 2 && !latest.chargeDelivery) continue;
        const saved = await update.mutateAsync({ id: latest.id, data: { deliveryFee: 2, chargeDelivery: false } });
        qc.setQueryData(getGetInvoiceQueryKey(saved.id), saved);
        qc.setQueryData<Invoice[]>(getGetInvoicesQueryKey(), (rows) => rows?.map((row) => row.id === saved.id ? saved : row));
      }
      setOpen(false);
      setDone(true);
    } catch {
      setError("Could not finish all corrections. Some bills may already be updated. Retry completes only the remaining bills without adding a fee twice.");
    } finally {
      await Promise.allSettled([
        qc.invalidateQueries({ queryKey: getGetInvoicesQueryKey() }),
        qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }),
        qc.invalidateQueries({ queryKey: getGetCustomersQueryKey() }),
      ]);
      setApplying(false);
    }
  }

  if (q.isLoading) return null;
  if (q.isError) return <section className="panel approved-delivery-panel"><p>Could not check the approved delivery costs.</p><button className="btn btn-outline" onClick={() => void q.refetch()}>Retry</button></section>;
  if (!pending.length && !applying) return done ? <p className="pdf-feedback" role="status">Approved delivery costs are saved. Profit and outstanding balances are updated.</p> : null;
  return <section className="panel approved-delivery-panel" data-testid="approved-delivery-costs">
    <span className="eyebrow">APPROVED BILL CORRECTIONS</span>
    <h2 className="display">Record absorbed delivery costs</h2>
    <p>OMR 2 per matching bill, paid by our business. Customer bills will not increase. Other orders are not affected.</p>
    <ul>{pending.map((invoice) => <li key={invoice.id}><strong>{invoice.number}</strong><span>{invoice.customerName}</span><b className="mono">OMR 2.000</b></li>)}</ul>
    <AlertDialog open={open} onOpenChange={(value) => { if (!applying) setOpen(value); }}>
      <AlertDialogTrigger asChild><button className="btn btn-primary" data-testid="button-approved-delivery-costs">Apply approved delivery costs</button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Apply delivery costs to {pending.length} bill{pending.length === 1 ? "" : "s"}?</AlertDialogTitle><AlertDialogDescription>This sets each listed bill's delivery cost to OMR 2, absorbed by our business, and recalculates profit. It does not add a customer charge or change product quantities. Fees already recorded correctly are skipped.</AlertDialogDescription></AlertDialogHeader>
        <ul className="approved-delivery-confirm-list">{pending.map((invoice) => <li key={invoice.id}>{invoice.number} · {invoice.customerName}</li>)}</ul>
        {error && <p className="form-error" role="alert">{error}</p>}
        <AlertDialogFooter><AlertDialogCancel disabled={applying}>Not now</AlertDialogCancel><AlertDialogAction disabled={applying} onClick={(event) => { event.preventDefault(); void apply(); }}>{applying ? "Saving…" : "Confirm corrections"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
