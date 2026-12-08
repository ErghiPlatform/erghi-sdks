---
title: Billing API (reads and actions)
description: Which billing routes exist, who can call them, and the errors checkout can return.
---

# Billing API

Checked against `BillingController` on 2026-12-08. Plan names, prices and allowances are on
[Billing and plans](../product/billing.md); they are not repeated here so there is one place to
keep them true. Base path `/api/v1/billing`. Billing routes that change money or the subscription
need `manage_billing`, which **cannot be granted to an API key**: these are for signed-in people
using the admin portal. An API key can only call the anonymous routes.

## Anyone (no sign-in)

| Route | Returns |
|---|---|
| `GET /plans` | The plan catalogue. |
| `GET /bootstrap` | One payload for the billing page: `plans`, `checkoutAvailable`, `supportsStarterTrial`, `enterprise` (`calendarUrl`, `plan`, `salesEnabled`) and `usage` (the caller's usage when signed in). |
| `GET /enterprise` | The Enterprise plan details and booking link. |

## Any signed-in member

`GET /current` returns the current workspace's plan and usage. `404 {"error": "Workspace not found."}` if the token's workspace no longer exists. Usage counters reset on the UTC calendar month ([definitions](../product/metrics.md#usage-and-cost)).

## Needs `manage_billing`

| Route | Notes |
|---|---|
| `GET /account/current` | Account-level usage across the workspaces you own. |
| `GET /invoices` | The account's invoices. The admin portal does not call this route; customers reach invoices and receipts through **Manage subscription** (`POST /portal`), as described on the billing page. |
| `POST /checkout` | Start a subscription checkout. |
| `POST /ai-reply-packs/checkout` | Buy a reply pack. Credits are added only when the provider's signed webhook confirms payment. |
| `POST /change-plan`, `POST /cancel` | Change or cancel the subscription. |
| `POST /portal` | Open the provider's customer portal (payment method, invoices). |
| `POST /add-agent`, `DELETE /remove-agent` | Add or remove a paid seat. |

Errors on these routes: `400 {"error": "..."}` for a refused action, `503` with
`code: PROVIDER_NOT_CONFIGURED` when the payment provider is not set up, and
`409 billing_managed_by_shopify` when the workspace is billed through Shopify (Paddle money
actions are refused; the plan is managed in the Shopify admin).

:::note Next release: checkout refuses a second subscription
In the next release, `POST /checkout` returns `409` with
`code: "subscription_already_active"` when the account already holds a live subscription (active,
trialing or past due). The body also has `pastDue` (true when the cause is a failed payment) and
`changePlanPath` (`/api/v1/billing/change-plan`). Use **change plan** to switch plans, or **Manage
subscription** to fix a failed payment; a second checkout would start a second subscription and
charge twice. Until that release, `main` does not return this code. Source: branch
`fix/billing-sweep-2026-12-08` (not merged when this was written).
:::

## Internal and provider routes

`GET /usage/{workspaceId}`, `GET /usage/{workspaceId}/ai-cost` and `POST /webhook/{provider}` are
for Erghi's own services and the payment provider. They authenticate with an internal service
credential or a provider signature, and are not for customer use.
