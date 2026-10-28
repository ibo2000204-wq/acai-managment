/** Company details from the customer's original receipt generator. */
export const invoiceCompany = {
  brand: "AÇAÍ DISTRIBUTION",
  tagline: "acaiee.om · Oman",
  legalName: "Al Somhan Integrated",
  address: "Oman, Muscat, Al Rusayl",
  registration: "CR 1368076",
  phone: "+968 9800 3031",
  paymentMobile: "98003031",
  bankName: "AHLI BANK",
  bankAccount: "1202173495300",
  footer: "Thank you for your business — freshly delivered, always frozen.",
};

export function invoicePaymentLabel(status: string, method?: string | null): string {
  if (status === "Paid") return method ? `Paid — ${method}` : "Paid";
  return status === "Overdue" ? "Overdue / On Credit" : "Pending / On Credit";
}
