---
"@quartz-community/explorer": patch
---

Clean up previous per-explorer click listeners before re-binding on `"nav"` and `"render"` events so in-place `"render"` dispatches without `"prenav"` (such as `@quartz-community/encrypted-pages` decryption) do not stack duplicate `.explorer-toggle` listeners (#61).
