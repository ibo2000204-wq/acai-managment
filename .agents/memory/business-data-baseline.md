---
name: Business data baseline
description: User's sales cutoff and fresh inventory setup, plus a workbook date-order pitfall.
---

The user requested sales from October 24, 2026 onward, zero inventory and no imported purchases so they can enter those themselves. Keep the full customer list, consolidating clear spelling variants but not uncertain identities or distinct branches.

**Why:** The user wants to manage new stock and purchases themselves while retaining recent sales and their customer directory.

**How to apply:** Historical retained sales belong in reporting, but must not subtract from the new zero-on-hand inventory baseline. Do not restore removed workbook history or duplicate customers on restart.

Corrections or deletion of those historical sales must also leave current stock unchanged. New invoices should adjust stock normally, including reversing quantities when deleted.

**Why:** Editing a historical reporting-only record must not introduce stock that the user has never entered after the reset.

**How to apply:** Distinguish historical sales from stock-affecting invoices; do not use a fixed quantity offset that becomes incorrect when a historical invoice changes.

Older August workbook rows contain reversed day/month dates that appear as November and December. Filtering the source only by date can wrongly retain those older sales.

**Why:** Neighboring invoice rows are August 10–13, while intervening entries parse as November 8 and December 8.

**How to apply:** Use the original workbook row order to identify the October 24 starting point when reimporting, not just a date comparison across the entire workbook.
