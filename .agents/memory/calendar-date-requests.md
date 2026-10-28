---
name: Calendar date requests
description: Why editable invoice date requests use date-only strings rather than generated Date coercion.
---

Invoice calendar date requests should stay YYYY-MM-DD strings with actual calendar validation, rather than relying on the OpenAPI date format for request coercion.

**Why:** This workspace's generator turns OpenAPI format date request values into JavaScript Dates, while database calendar-date columns accept strings. Coercion also accepts some impossible dates by rolling them into another month. Date-only strings with calendar round-trip validation preserve the chosen day without time-zone conversion.

**How to apply:** For future editable business dates, validate both date-only shape and calendar validity, then persist the string. Keep existing response date contracts unchanged unless deliberately migrating their consumers.

Payment aging is elapsed calendar days in Asia/Muscat since each unpaid invoice's date. A customer's summary age uses their oldest remaining unpaid invoice; paying or deleting it must recalculate that age.

**Why:** The user wants to monitor elapsed time for pending customer payments, but has not supplied payment terms or due dates. Age alone must not be mislabeled as days overdue.

**How to apply:** Keep explicit Overdue statuses separate from calculated elapsed days, clamp future invoice ages to zero, and label the date basis in the dashboard.
