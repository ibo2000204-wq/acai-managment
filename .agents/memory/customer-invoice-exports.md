---
name: Customer invoice exports
description: Source-of-truth and privacy rules for customer-facing invoice PDFs.
---

Customer invoice PDFs should carry the company name, company information, and payment information from the user's original açaí receipt generator.

**Why:** The user explicitly requested PDF sharing for customers and the same company/payment information as their supplied generator.

**How to apply:** Preserve those details when changing invoice layouts. The original generator specifies cash, bank-transfer, and pending/on-credit payment labels. The user subsequently supplied mobile-transfer and bank-account payment instructions separately; display both on customer invoices and PDFs. Use the configured application values, never invent bank details, and do not infer a payment method for historical invoices.

Only customer-facing invoice contents belong in exported PDFs; internal purchase costs and gross profit must stay out.

**Why:** PDFs are intended to be shared with customers, while the invoice screen also contains confidential business figures.

**How to apply:** Export the customer receipt rather than the full management page. If native file sharing is unavailable, provide a real PDF download and clear instructions to attach it manually.

Show a prominent Share PDF option immediately after adding a new invoice.

**Why:** The user asked to keep the share option right after adding an invoice.

**How to apply:** Make sharing visible on the successful-save screen, rather than requiring the user to find the invoice again.
