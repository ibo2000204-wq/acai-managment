---
name: Calendar date requests
description: Why editable invoice date requests use date-only strings rather than generated Date coercion.
---

Invoice calendar date requests should stay YYYY-MM-DD strings with actual calendar validation, rather than relying on the OpenAPI date format for request coercion.

**Why:** This workspace's generator turns OpenAPI format date request values into JavaScript Dates, while database calendar-date columns accept strings. Coercion also accepts some impossible dates by rolling them into another month. Date-only strings with calendar round-trip validation preserve the chosen day without time-zone conversion.

**How to apply:** For future editable business dates, validate both date-only shape and calendar validity, then persist the string. Keep existing response date contracts unchanged unless deliberately migrating their consumers.
