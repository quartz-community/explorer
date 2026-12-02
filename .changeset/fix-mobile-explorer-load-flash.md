---
"@quartz-community/explorer": patch
---

Prevent the mobile explorer drawer from flashing open and sliding out on page load by keeping `.explorer-content` hidden across the `checkVisibility()` layout check until `.collapsed` is applied.
