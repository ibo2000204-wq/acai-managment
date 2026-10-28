import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

/** Capture only the customer receipt, never internal product costs/profit. */
export async function createInvoicePdf(receipt: HTMLElement, invoiceNumber: string): Promise<File> {
  await document.fonts.ready;
  let safePageEnds: number[] = [];
  const canvas = await html2canvas(receipt, {
    scale: 2,
    width: 760,
    windowWidth: 1200,
    backgroundColor: "#fffdf8",
    useCORS: true,
    logging: false,
    onclone: (_document, element) => {
      Object.assign(element.style, {
        width: "760px", maxWidth: "none", margin: "0", borderRadius: "0",
        boxShadow: "none", animation: "none", transform: "none",
      });
      for (const table of element.querySelectorAll<HTMLElement>(".table-scroll")) {
        Object.assign(table.style, { overflow: "visible", width: "100%", margin: "0" });
      }
      const top = element.getBoundingClientRect().top;
      safePageEnds = Array.from(element.querySelectorAll<HTMLElement>(
        ".receipt-brand, .receipt-meta, .receipt-customer, tr, .receipt-payment, .receipt-bottom, .receipt-payment-options, .receipt-thanks",
      )).map((block) => block.getBoundingClientRect().bottom - top).sort((a, b) => a - b);
    },
  });
  if (canvas.width === 0 || canvas.height === 0) throw new Error("The invoice could not be rendered.");

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title: `Invoice ${invoiceNumber}`, author: "Al Somhan Integrated", subject: "Customer invoice" });
  const margin = 12;
  const contentWidth = 210 - margin * 2;
  const maxHeightPixels = Math.floor((297 - margin * 2 - 6) * canvas.width / contentWidth);
  const scale = canvas.width / 760;
  let offset = 0;
  let pageNumber = 1;
  while (offset < canvas.height) {
    const limit = Math.min(offset + maxHeightPixels, canvas.height);
    const safeEnds = safePageEnds.map((end) => Math.floor(end * scale))
      .filter((end) => end > offset + maxHeightPixels * 0.4 && end <= limit);
    const end = limit === canvas.height ? limit : (safeEnds.at(-1) ?? limit);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = end - offset;
    const context = slice.getContext("2d");
    if (!context) throw new Error("PDF export is not supported in this browser.");
    context.drawImage(canvas, 0, offset, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
    if (pageNumber > 1) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.96), "JPEG", margin, margin, contentWidth, slice.height * contentWidth / canvas.width);
    pdf.setFontSize(8);
    pdf.setTextColor(130);
    pdf.text(`${invoiceNumber} | Page ${pageNumber}`, margin, 288);
    offset = end;
    pageNumber++;
  }
  const filename = `${invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
  return new File([pdf.output("blob")], filename, { type: "application/pdf" });
}

export function downloadInvoicePdf(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
