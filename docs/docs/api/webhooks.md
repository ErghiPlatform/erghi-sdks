---
title: Webhooks API
description: Routes for creating and managing webhook endpoints and reading their delivery log.
---

# Webhooks API

Checked against `WebhooksController` on 2026-12-08. Events, the payload envelope, signatures and retries are in
[Webhooks](../product/integrations.md#webhooks); a worked example is in the [quick start](../developers/quickstart.md#4-create-a-webhook-and-verify-its-signature).

**Access.** Every route is `/api/v1/webhooks...` and needs the `manage_integrations` permission (the same-named
scope on an API key). An API key also needs `chat:read`, otherwise `403 scope_required`. Creating, switching on,
testing and resending need a plan with webhooks (Starter and above): `403 plan_webhooks_required`. Listing,
reading, switching off and deleting always work.

## Endpoint object

```json
{
  "id": "…", "url": "https://example.com/erghi", "description": null,
  "eventTypes": ["conversation.created"], "isActive": true, "disabledReason": null,
  "consecutiveFailedDeliveries": 0, "lastSuccessAt": null, "lastFailureAt": null,
  "createdAt": "…", "updatedAt": "…"
}
```

The signing secret is never part of this object.

## Routes

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/webhooks/event-types` | none | `{ apiVersion, eventTypes: [{ name, description }] }` | |
| `GET /api/v1/webhooks` | none | `{ planAllowsWebhooks, plan, maxEndpoints, endpoints: [endpoint] }` | |
| `POST /api/v1/webhooks` | `{ url, description?, eventTypes: [] }` | `201 { endpoint, secret }`; the secret is returned only this once | `400 validation_failed` (see URL rules); `403 plan_webhooks_required`; `403 insights_required_for_event`; `409 webhook_endpoint_limit` (max 10 per workspace) |
| `GET /api/v1/webhooks/{id}` | none | endpoint | `404` |
| `PUT /api/v1/webhooks/{id}` | any of `url`, `description`, `eventTypes`, `isActive` | endpoint | `400`; `403 plan_webhooks_required` (switching on only); `403 insights_required_for_event`; `404` |
| `DELETE /api/v1/webhooks/{id}` | none | `204`, and its deliveries are deleted | `404` |
| `POST /api/v1/webhooks/{id}/rotate-secret` | none | `{ secret }`; the old secret stops working immediately | `404` |
| `POST /api/v1/webhooks/{id}/test` | none | a delivery object for a `webhook.test` event, sent right away | `403 plan_webhooks_required`; `404` |
| `GET /api/v1/webhooks/{id}/deliveries?status=&limit=&offset=` | none | `{ total, items: [delivery] }`, newest first; `limit` 1 to 100 (default 25), `offset` from 0 | `400 invalid_status` (use `pending`, `succeeded`, `failed` or `skipped`); `404` |
| `GET /api/v1/webhooks/deliveries/{deliveryId}` | none | delivery, including `payload` and `lastResponseBody` | `404` |
| `POST /api/v1/webhooks/deliveries/{deliveryId}/retry` | none | delivery after an immediate send | `403 plan_webhooks_required`; `404`; `409 webhook_delivery_pending` |

Request fields are camelCase. `eventTypes` must be names from `GET /api/v1/webhooks/event-types`, and at least one
(`400`, "Unknown event type"). `webhook.test` is not accepted.

`agent.status_changed` shows teammates' away reasons, so subscribing to it, or changing the URL of an endpoint that
has it, also needs `view_insights` or `manage_workforce` (`403 insights_required_for_event`).

**URL rules** (a `400` with `errors.url`): `https://` only, port 443, no username or password in the URL, at most
2,048 characters, and a public host name (no IP addresses, single-word or internal names, or Erghi's own domains).
The description is at most 200 characters.

## Delivery object

```json
{
  "id": "…", "endpointId": "…", "eventId": "evt_…", "eventType": "conversation.created",
  "status": "succeeded", "attempts": 1, "nextAttemptAt": null, "lastAttemptAt": "…",
  "lastResponseStatus": 200, "lastResponseBody": null, "lastError": null,
  "lastDurationMs": 120, "createdAt": "…", "completedAt": "…", "payload": null
}
```

`payload` and `lastResponseBody` are `null` in lists and in the answers of `test` and `retry`; fetch a single
delivery with `GET /api/v1/webhooks/deliveries/{deliveryId}` to read them. For an `agent.status_changed` delivery
they stay hidden unless you also hold `view_insights` or `manage_workforce`. `status` is one of `pending`,
`succeeded`, `failed`, `skipped`.
