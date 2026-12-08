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

:::note Next release: checkout refuses a second subscription, and billing 503s carry a code
Everything in this note is in the next release. `main` does not return these codes on 2026-12-09.
Source: branch `fix/billing-sweep-2026-12-08` (not merged when this was written); the codes are
defined in `Erghi.Billing/Domain/Exceptions/BillingExceptions.cs` and mapped to responses in
`BillingController` (`POST /checkout` and `POST /change-plan`).

Every body has `error` (a sentence a person can read; show it) and `code` (stable, for clients).

| Status | `code` | When it fires | Extra |
|---|---|---|---|
| `409` | `subscription_already_active` | The account already holds a live subscription (active, trialing or past due). A second checkout would start a second subscription and charge twice. | `pastDue` (true when the cause is a failed payment), `changePlanPath` (`/api/v1/billing/change-plan`) |
| `409` | `subscription_cancel_scheduled` | The live subscription is scheduled to end at the close of the billing period. It still bills until then. Change plan removes the scheduled cancellation; or wait for it to end and subscribe again. | `changePlanPath` |
| `409` | `checkout_in_progress` | An earlier plan checkout for this customer may still be paid (a payment attempt that has not failed) or was touched in the last few minutes. Finish it, or wait a few minutes. | none |
| `503` | `billing_unavailable` | Erghi's own coordination store (the checkout lock or the idempotency cache) is down or timed out. Checkout fails closed. Nothing was charged. | `Retry-After: 30` header |
| `503` | `billing_provider_unavailable` | The payment provider answered a status lookup with an error, so Erghi could not check for an existing subscription or open checkout. No checkout was started and nothing was charged. | `Retry-After: 30` header |

Use **change plan** to switch plans, or **Manage subscription** to fix a failed payment. Both
`503` codes are raised before anything that moves money has been attempted, so retrying after the
`Retry-After` seconds is safe, and the `503` is not cached against an `Idempotency-Key`. The two
`503`s are separate from the `503 PROVIDER_NOT_CONFIGURED` above.

Not verified: whether `POST /ai-reply-packs/checkout` returns these codes. In the code read for
this note it does not catch them separately, so do not rely on them there.
:::

## Internal and provider routes

`GET /usage/{workspaceId}`, `GET /usage/{workspaceId}/ai-cost` and `POST /webhook/{provider}` are
for Erghi's own services and the payment provider. They authenticate with an internal service
credential or a provider signature, and are not for customer use.
