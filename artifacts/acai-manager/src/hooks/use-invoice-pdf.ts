import { useEffect, useState, type RefObject } from "react";
import type { Invoice } from "@workspace/api-client-react";
import { createInvoicePdf, downloadInvoicePdf } from "@/lib/invoice-pdf";

export function useInvoicePdf(receiptRef: RefObject<HTMLElement | null>, invoice: Invoice | undefined) {
  const [prepared, setPrepared] = useState<{ invoice: Invoice; file: File } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setMessage("");
    const element = receiptRef.current;
    if (!invoice || !element) return;
    void createInvoicePdf(element, invoice.number)
      .then((file) => { if (!cancelled) setPrepared({ invoice, file }); })
      .catch(() => {
        if (!cancelled) setError("Could not prepare the invoice PDF. Please retry or use Print.");
      });
    return () => { cancelled = true; };
  }, [invoice, receiptRef, attempt]);

  // A date/payment change invalidates the old PDF immediately.
  const file = prepared && prepared.invoice === invoice ? prepared.file : null;
  const download = () => {
    if (!file) return;
    downloadInvoicePdf(file);
    setMessage("PDF downloaded. You can attach it to WhatsApp or email.");
  };
  const share = async () => {
    if (!file || sharing) return;
    setMessage("");
    setError("");
    // File is prepared before the click to preserve native share user activation.
    if (!navigator.canShare?.({ files: [file] }) || !navigator.share) {
      download();
      return;
    }
    setSharing(true);
    try {
      await navigator.share({ files: [file], title: `Invoice ${invoice?.number}` });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setMessage("Sharing could not open. Use Download PDF, then attach it to your message.");
      }
    } finally {
      setSharing(false);
    }
  };
  return { ready: Boolean(file), error, message, sharing, download, share, retry: () => setAttempt((value) => value + 1) };
}
