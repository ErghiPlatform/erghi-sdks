---
sidebar_position: 6
title: API integrations and webhooks
description: Let the assistant look things up and act in your own systems safely, and send Erghi's events to your server.
---

# API integrations and webhooks

## Connect your API

The assistant can call your own API to answer questions your knowledge base can't, such as *where is
my order?* or *what's my balance?*, and, when you allow it, to make changes for the customer.

Go to **Deploy → API integrations** and upload an **OpenAPI** (Swagger) spec of your API. Erghi
lists its endpoints and the assistant can use them as tools.

- **Credentials.** Choose how Erghi signs in to your API: API key, bearer token, basic auth, OAuth
  bearer, or **OAuth 2.0 client credentials**, where Erghi requests a token from your token endpoint,
  keeps it until it expires and fetches a new one when your API answers `401`. Credentials are stored
  encrypted and never shown to the assistant.
- **Test requests.** Expand an endpoint, fill in its parameters and body, and send a real request to
  see what comes back.
- **Timeout.** 1 to 60 seconds per endpoint; 20 seconds if you leave it empty.
- **Keep it current.** Change the base URL, refresh the endpoint list or replace the spec when your
  API changes. Turn an integration off to stop the assistant using it without deleting it.

### AI tool settings

**AI tool settings** decide what the assistant may choose and what it may not.

- **Bindings** fill a parameter from the conversation instead of letting the AI choose it. A bound
  parameter is hidden from the AI. Use these placeholders:

  | Placeholder | Filled with |
  |---|---|
  | `{{identity.sub}}` | The signed-in user's ID from the [identity token](./widgets.md#signed-in-visitors). |
  | `{{secret.key}}` | A value your site passed with `setSecureContext`, such as the user's own access token (for example a header `Authorization: Bearer {{secret.access_token}}`). |
  | `{{metadata.key}}` | A visitor detail passed with `identify` or `data-visitor-context`. |
  | `{{conversation.id}}` | The Erghi conversation ID. |

  For example, bind `customer_id` to `{{identity.sub}}` and the assistant can only ever read the
  signed-in customer's own orders.
- **Instructions** tell the AI when to use the API and how to read its response.

You can set these for the whole integration and override them per endpoint.

Values in `{{metadata.*}}` come from the browser, so a visitor could change them. Use
`{{identity.*}}` for anything that decides whose data is read or changed.

## Action policies

**Settings → Workspace → Action Policies** guards sensitive operations, such as changing a phone
number or cancelling an order, until the customer has been verified.

A policy names the operations it protects and the steps that must happen first. For example:
*before `update_phone`, call `verify_customer_id`*. Until the steps are done, the assistant is
refused and tells the customer what's needed.

- **Require identity**: refuse the operation unless your site passed a signed identity token for
  this conversation.
- **Argument rules**: refuse the call unless an argument equals a value, such as
  `user_id = {{identity.sub}}`.
- **Success when**: by default any successful response (HTTP 2xx) completes a step, even one that
  says verification failed. Set a field and value to require, for example, `verified = true` in the
  response.
- **Target**: tie a step to one subject, so verifying one order doesn't unlock another.
- **Valid for**: how long a completed step counts, from 1 to 1,440 minutes (24 hours by default).
- **Test** shows what the policy would decide for a call, without a chat. Nothing is called, changed
  or logged.

Every decision is recorded, and you can see how often each policy allowed or blocked a call.

## Webhooks

Webhooks send Erghi's events to your own server as they happen, for example to update your CRM when
a contact changes or to alert someone when an SLA is breached. Add endpoints under **Deploy → API
integrations → Webhooks**. Webhooks are on the Starter plan and above, with up to 10 endpoints per
workspace.

### Events

| Group | Events |
|---|---|
| Conversations | `conversation.created`, `conversation.queued` (waiting for a person), `conversation.assigned`, `conversation.unassigned`, `conversation.team_changed`, `conversation.priority_changed`, `conversation.labels_changed`, `conversation.snoozed`, `conversation.unsnoozed`, `conversation.closed`, `conversation.reopened` |
| Messages | `message.created` (from the visitor, the AI or an agent) |
| Contacts | `contact.created`, `contact.updated`, `contact.merged`, `contact.blocked`, `contact.unblocked`, `contact.deleted` (erased) |
| Service levels | `sla.warning`, `sla.breached` |
| Satisfaction | `csat.submitted` |
| Agents | `agent.status_changed` |
| Social | `social.comment.received`, `social.comment.replied`, `social.comment.hidden`, `social.connection.needs_reauth` |
| Testing | `webhook.test`, sent by **Send test event** |

Every body has the same envelope, with snake_case fields:

```json
{
  "id": "evt_…",
  "type": "conversation.created",
  "api_version": "…",
  "created_at": "2026-12-01T10:00:00Z",
  "workspace_id": "…",
  "data": { }
}
```

Within one `api_version`, fields are only added, never removed or renamed.

### Verifying requests

Every request is signed with the endpoint's signing secret, following
[Standard Webhooks](https://www.standardwebhooks.com/): the `webhook-id`, `webhook-timestamp` and
`webhook-signature` headers. The secret is shown once when you create the endpoint; **Rotate secret**
replaces it immediately.

Verify every request against the raw body before you trust it. Any Standard Webhooks library works,
or use the helper in the JavaScript SDK:

```ts
import { verifyWebhook } from '@erghi-ai/sdk';

app.post('/erghi-webhook', express.raw({ type: 'application/json' }), (req, res) => {
  verifyWebhook(process.env.ERGHI_WEBHOOK_SECRET!, req.headers, req.body); // throws if invalid
  const event = JSON.parse(req.body.toString('utf8'));
  // handle event.type …
  res.sendStatus(200);
});
```

Requests older than five minutes are rejected by the helper. Use the `webhook-id` header to ignore a
delivery you have already processed.

### Delivery and retries

- Answer with any `2xx` within 10 seconds. Anything else counts as a failure.
- A failed delivery is tried again up to 8 times over about 27 hours, so a short outage on your side
  loses nothing.
- After 5 deliveries in a row fail for good, or if your endpoint answers `410 Gone`, the endpoint is
  switched off. Turn it back on when it's fixed.
- **Recent deliveries** shows each attempt with its status and response, and you can **Resend** one.
