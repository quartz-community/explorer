---
"@quartz-community/explorer": patch
---

Preserve `baseUrl`'s subpath prefix in Explorer folder and file links when `<body data-basepath>` is empty (such as reverse-proxy-stripped subpath deployments or Quartz 5.0.0) without breaking root local `--serve` sessions.
