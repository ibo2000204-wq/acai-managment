import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Trash2 } from "lucide-react";
import {
  type Invoice, useDeleteInvoice, getGetInvoiceQueryKey, getGetInvoicesQueryKey,
  getGetProductsQueryKey, getGetDashboardQueryKey, getGetCustomersQueryKey, getGetPurchasesQueryKey,
} from "@workspace/api-client-react";
import {
  AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel,
} from "@/components/ui/alert-dialog";

export function InvoiceDeleteControl({ invoice }: { invoice: Invoice }) {
  const mutation = useDeleteInvoice();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  return <AlertDialog>
    <AlertDialogTrigger asChild>
      <button type="button" className="btn btn-danger" data-testid="button-delete-invoice"><Trash2 size={15} />Delete invoice</button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete invoice {invoice.number}?</AlertDialogTitle>
        <AlertDialogDescription>
          This permanently removes this invoice and its items from sales, profit, and customer totals.
          {" "}{invoice.affectsStock === false
            ? "This is a historical sale, so current stock will not change."
            : "Its sold quantities will be returned to current stock."}
          {" "}The customer stays in your customer list. This cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {mutation.isError && <p className="form-error" role="alert">Could not delete the invoice. Please retry.</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={mutation.isPending}>Keep invoice</AlertDialogCancel>
        <AlertDialogAction disabled={mutation.isPending} onClick={(event) => {
          event.preventDefault();
          mutation.mutate({ id: invoice.id }, {
            onSuccess: async () => {
              qc.removeQueries({ queryKey: getGetInvoiceQueryKey(invoice.id) });
              await Promise.all([
                qc.invalidateQueries({ queryKey: getGetInvoicesQueryKey() }),
                qc.invalidateQueries({ queryKey: getGetProductsQueryKey() }),
                qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }),
                qc.invalidateQueries({ queryKey: getGetCustomersQueryKey() }),
                qc.invalidateQueries({ queryKey: getGetPurchasesQueryKey() }),
              ]);
              navigate("/invoices");
            },
          });
        }} data-testid="button-confirm-delete-invoice">{mutation.isPending ? "Deleting…" : "Delete permanently"}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
