---
title: Savings API
description: "The savings figure: what the AI saved, from the cost per conversation you enter."
---

# Savings API

Checked against `SavingsController` and `SavingsService` on 2026-12-09. Routes are under `/api/v1/savings`.

| Route | Scope | Body or query | Success |
|---|---|---|---|
| `GET /api/v1/savings/settings` | `view_insights` | none | `{ configured, settings }`; `settings` is `null` until set |
| `GET /api/v1/savings/summary?period=` | `view_insights` | `period` is `current` (this UTC month so far, the default) or `previous` | summary object |
| `PUT /api/v1/savings/settings` | billing permission (a person only; **not available to API keys**) | `{ costPerConversation, currency?, monthlyEmailEnabled? }` | the saved settings |

## Settings

```json
{ "costPerConversation": 4.5, "currency": "USD", "monthlyEmailEnabled": true, "updatedAt": "..." }
```

Validation (`400` with `code: "validation_failed"`): `costPerConversation` must be more than 0 and at most 100,000; `currency` must be `USD`, `EGP` or `SAR`.

## Summary

`configured`, `period`, `fromUtc`, `toUtc`, `resolvedConversations`, `costPerConversation`, `currency`, `gross` (resolved conversations times the cost, rounded to 2 places), `plan`, `planCost` (this workspace's share of the plan's monthly list price; `null` on Free and Enterprise), `workspaceCount`, `net`, `isPilot`, `monthlyEmailEnabled`. Money fields are `null` until a cost per conversation is saved.

Not verified in this pass: how `net` is computed beyond `gross` and `planCost`, and whether `resolvedConversations` uses the same definition as [Reports](../product/metrics.md).
