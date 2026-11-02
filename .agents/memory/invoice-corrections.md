---
name: Invoice correction rules
description: Financial integrity decisions for editing and deleting saved invoices.
---

Correcting quantities or selling prices must preserve the original unit cost for an unchanged product. Catalog costs apply only to newly added or changed products.

**Why:** A later catalog cost change must not silently rewrite profit on an earlier sale. Metadata-only corrections must also preserve original imported totals.

**How to apply:** Distinguish original invoice lines from new lines when saving corrections, and recalculate financial totals transactionally when the items actually change.

Invoice numbers must not be recycled after deletion.

**Why:** An invoice may already have been shared with a customer; reusing its number for another sale creates ambiguity.

**How to apply:** Keep allocation monotonic independently of the remaining invoice records, including when the highest-numbered invoice has been deleted.

Delivery fees are optional per invoice. The actual fee always counts as a business cost. When the business absorbs it, the customer total stays unchanged and profit decreases. When charged to the customer, add the same fee to revenue and cost.

**Why:** The user sometimes absorbs delivery fees and sometimes charges customers, and explicitly wants delivery included in cost. They confirmed that customer-paid delivery goes entirely to the driver and must add no extra profit.

**How to apply:** Keep delivery separate from product quantities. Preserve original product financial snapshots during fee-only edits, never count delivery as units sold, and show the customer's delivery charge or “Included (no charge)” on the PDF without exposing absorbed costs.
