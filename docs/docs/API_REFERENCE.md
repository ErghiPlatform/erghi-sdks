---
title: API reference
description: Authentication, rate limits, conversations, insights, inbox and contacts endpoints, real-time events and errors of the Erghi REST API.
---

# API reference

- **Base URL:** `https://api.erghi.ai`
- **Format:** JSON in and out, with camelCase field names unless a section says otherwise. Times are
  UTC in ISO 8601.

The [SDKs](./developers/sdks.md) wrap these endpoints. To put a chat on your website you don't need
the API at all: use the [chat widget](./product/widgets.md).

## Authentication

Send a bearer token with every request:

```http
Authorization: Bearer <access_token>
```

The workspace always comes from the token. No endpoint takes a workspace ID.

There are two kinds of token.

### API key token (for your backend)

Create an API key under **Deploy → Agent API keys** (Growth and Enterprise) and exchange its client
ID and secret for a token:

```http
POST /api/v1/auth/token
Content-Type: application/json

{
  "grant_type": "client_credentials",
  "client_id": "<client id>",
  "client_secret": "<client secret>"
}
```

```json
{
  "access_token": "eyJhbGciOi…",
  "token_type": "Bearer",
  "expires_in": 7200
}
```

The token lasts two hours; request a new one when it expires. The form-encoded version of the same
request also works. A wrong or expired key answers `401` with `{ "error": "invalid_client" }`.

A key reaches only what its scopes allow, mostly through the `/api/v1/agent/` routes. See
[API keys](./guides/CLIENT_CREDENTIALS_INTEGRATION.md) for the scopes and the full list of routes a key
can call.

### Teammate token (for your own internal tools)

A signed-in teammate's token carries that person's role and permissions:

```http
POST /auth/v1/token?grant_type=password
Content-Type: application/json

{ "email": "agent@yourcompany.com", "password": "…" }
```

The response holds an `access_token` and a `refresh_token`.

#### Two-factor authentication

Every Owner must use a second factor, and any teammate who has enrolled one must use it. Until the
session has passed the second factor, Erghi refuses the request with `403`:

```json
{ "error": "…", "message": "…", "code": "mfa_enrollment_required" }
```

- `mfa_enrollment_required`: the person has no second factor yet (an Owner who has not set one up).
- `mfa_required`: a factor exists, but this session has only passed the password.

Only these calls work before the second factor: `GET /api/v1/auth/mfa/status`,
`POST /api/v1/auth/mfa/recover` and `POST /api/v1/auth/sso/complete`. Send the `access_token` as
`Authorization: Bearer <token>`. To finish sign-in with an authenticator app:

```http
POST /auth/v1/factors                       { "factor_type": "totp", "friendly_name": "my-script" }   # first time only; returns id and totp.secret
POST /auth/v1/factors/{id}/challenge        {}                                                        # returns { "id": "<challenge id>" }
POST /auth/v1/factors/{id}/verify           { "challenge_id": "<challenge id>", "code": "123456" }    # returns a new session
```

Use the `access_token` from the verify response. `GET /api/v1/auth/mfa/status` then reports
`"aal": "aal2"`. Recovery codes come from `POST /api/v1/auth/mfa/recovery-codes` (needs the verified
session; the response is `{ "codes": [...] }`, shown once). Verifying a code is limited to 50
attempts per account per day.

API keys, the MCP server and single sign-on accounts are not asked for a second factor, so
unattended automation should use an [API key](#api-key-token-for-your-backend), not a person's login.

## Rate limits

Limits are fixed one-minute windows set in the gateway. The counter belongs to the signed-in user's
token (its `sub`) when the request carries a valid sign-in token; otherwise it belongs to the
caller's IP address. API-key tokens are not sign-in tokens, so **API-key traffic is counted per IP
address**, not per key.

| Requests | Limit per minute |
|---|---|
| Most endpoints, including `POST /api/v1/auth/token` (API-key exchange) | 300 |
| Sign-in: `/auth/v1/*` and `/api/auth*` | 10 |
| Verifying a second factor (`POST /auth/v1/factors/{id}/verify`) | 50 per account per day |
| Visitor chat endpoints (`/api/conversations/*`, `/api/widgets/*`, `/hubs/*`) without sign-in | 60 per IP |
| Bulk actions (`/api/v1/conversations/bulk`, applying a macro) | 20 |
| MCP endpoint (`/api/mcp`) | 30 |
| Satisfaction survey (`/api/v1/public/csat`) | 20 per IP |
| Workspace sign-up (`/api/v1/workspaces/register`) and the contact form (`/api/v1/enterprise/contact`) | 5 per IP |

A signed-in teammate calling `/api/conversations/*`, `/api/widgets/*` or `/hubs/*` is counted under
the 300 limit, not the visitor limit. Health checks are not limited. Over the limit you get
`429 Too Many Requests`, a `Retry-After` header with the seconds to wait, and:

```json
{ "error": "Rate limit exceeded", "retryAfter": 12 }
```

## Pagination

There is no single list envelope. Each family of routes answers in its own shape, so read the
shape for the route you call.

| Routes | Query | Response |
|---|---|---|
| Conversations and messages: `/api/conversations`, `/api/conversations/{id}/messages`, `/api/v1/agent/conversations`, `/api/v1/agent/conversations/{id}/messages` | `page` (from 1, default 1), `limit` (default 50) | `{ "data": [...], "total", "page", "limit", "totalPages" }` |
| Contacts (`/api/v1/contacts`, `/api/v1/agent/contacts`), social posts and comments, insights conversations | `page`, `pageSize` (default 25 for contacts) | `{ "items": [...], "total", "page", "pageSize" }` |
| Admin conversation list (`/api/admin/conversations`) | `page`, `limit` | `{ "items": [...], "totalCount", "page", "pageSize", "totalPages", "statusCounts" }` |
| Audit log (`/api/v1/security-audit`) | `limit` (1 to 200), `offset` | `{ "items": [...], "total", "limit", "offset" }` |
| Webhook deliveries | `limit` (1 to 100) | `{ "total", "items": [...] }` |
| Automation runs | `limit` (1 to 100) | `{ "runs": [...], ... }` (a cursor, not a page number) |

Many other list routes (macros, widgets, teams, notifications and similar) return a plain JSON
array with no paging.

Send `page` of 1 or more and `limit` or `pageSize` between 1 and 100. The agent API, contacts and
the admin list clamp out-of-range values to that range. `/api/conversations` and
`/api/conversations/{id}/messages` do **not** clamp today: values outside 1 to 100 can give a `500`
or an oversized page, so stay inside the range. These two routes clamp the same way (`PageRules.Clamp` in `ChatService`). A non-number such as `limit=abc` returns `400`.

## Conversations

With a **teammate token**, use the routes below. With an **API key**, use the matching
[`/api/v1/agent/conversations`](./guides/CLIENT_CREDENTIALS_INTEGRATION.md#what-a-key-can-call)
routes; these ones answer `403` to a key.

A teammate only sees the conversations their permissions allow (all, their teams', or their own).

| Method and path | What it does |
|---|---|
| `GET /api/conversations` | List conversations. Query: `page`, `limit` (default 50), `status`, `widgetId`. |
| `GET /api/conversations/{id}` | One conversation. Not a public route: it needs either a signed-in caller from the same workspace (a teammate, or an API key with `chat:read`) or, for a visitor, the `X-Visitor-Token` header from when the conversation was created. A visitor token stops working once the conversation is resolved or closed. |
| `GET /api/conversations/{id}/messages` | Its messages, paginated. Same access rule as above. |
| `POST /api/conversations/{id}/messages` | Reply. Body: `{ "content": "…" }`. Same access rule as above, but an API key needs `chat:write`. |
| `POST /api/conversations/{id}/assign` | Assign. Body: `{ "agentId": "<user id>" }`, an active member of the workspace. |
| `POST /api/conversations/{id}/take` | Assign it to yourself. |
| `POST /api/conversations/{id}/unassign` | Put it back in the queue. `409` if it is resolved or closed. |
| `POST /api/conversations/{id}/return-to-assistant` | Hand it back to the AI assistant. |
| `POST /api/conversations/{id}/close` | Resolve it. |
| `POST /api/conversations/{id}/read` | Mark it read for you. |
| `GET /api/conversations/unread-count` | How many of your conversations have unread messages. |

**Conversation**

```json
{
  "id": "…",
  "workspaceId": "…",
  "widgetId": "…",
  "visitorId": "…",
  "assignedAgentId": null,
  "status": "Open",
  "channel": "widget",
  "startedAt": "2026-12-01T10:00:00Z",
  "closedAt": null,
  "metadata": {
    "pageUrl": "https://example.com/pricing",
    "referrer": null,
    "ipAddress": null,
    "inactivityWarningSentAt": null,
    "browserLanguage": "en"
  },
  "queuedAt": null,
  "escalatedAt": null,
  "queuePosition": null,
  "messageCount": 4,
  "lastMessage": { "content": "Thanks!", "timestamp": "2026-12-01T10:04:00Z" },
  "isRead": true,
  "visitorToken": null
}
```

- `status` is one of `Open`, `Assigned`, `Queued` (waiting for a person), `Resolved` or `Closed`.
- `escalatedAt` is set when the conversation was handed from the AI assistant to a person.
- `metadata` can also hold extra keys the widget or a channel adds.
- `visitorToken` is filled only in the response that creates a conversation (the visitor's own
  client needs it); every other response leaves it `null`.

**Message**

```json
{
  "id": "…",
  "conversationId": "…",
  "sender": "bot",
  "senderId": null,
  "type": "Text",
  "content": "Orders ship within two days.",
  "attachments": null,
  "createdAt": "2026-12-01T10:00:05Z",
  "readAt": null,
  "isAI": true,
  "aiModel": "…",
  "source": null,
  "actions": [{ "id": "…", "kind": "reply", "label": "Track my order", "text": "Track my order" }],
  "replyToMessageId": null,
  "replyOrigin": "ErghiAi",
  "replyEngineName": null,
  "products": null
}
```

- `sender` is `visitor`, `agent` or `bot` (the AI assistant). `isAI` is `true` on AI replies and
  `aiModel` names the model that wrote it.
- `type` is `Text`, `Image`, `File` or `System`.
- `source` says where a message came from, for example `voice` for a transcribed voice note.
- `actions` are the buttons under an AI reply. Each has `id`, `kind` (`reply`, `link`, `app` or
  `handoff`), `label`, and `text` or `url` when the kind uses one.
- `replyOrigin` on bot replies is `ErghiAi`, `ExternalAgent` or `CustomModel`; `replyEngineName`
  is the name of your reply engine when one wrote it. Both are `null` for
  visitors and people.
- `products` are product cards under an AI reply (`id`, `title`, `price`, `compareAtPrice`,
  `currency`, `inStock`, `imageUrl`, `url`, `variantId`, `hasMultipleVariants`), otherwise `null`.
- `attachments` is a list of `{ id, filename, contentType, size, url, scanStatus, scannedAt,
  threatName }`. `scanStatus` is `Pending`, `Clean`, `Infected` or `Error`. `url` is a signed link
  that expires, so fetch the message again instead of storing it.

Labels, notes, priority, snooze, teams and bulk actions are described in
[Inbox and contacts](#inbox-and-contacts) below and in the
[API keys guide](./guides/CLIENT_CREDENTIALS_INTEGRATION.md#what-a-key-can-call).

### Visitor side

The chat widget starts conversations and sends the visitor's messages through
`/api/conversations` without sign-in. Each conversation gets its own visitor token, and only
websites on the widget's allowed domains can start one. Use the [widget](./product/widgets.md) or
its JavaScript API rather than calling these routes yourself.

When your workspace has used its monthly conversations, starting a new one answers `402` with
`"error": "CONVERSATION_LIMIT_REACHED"`.

### Visitor identity

To tell Erghi who a signed-in visitor is, your backend signs a JWT with the workspace's identity secret
(**Deploy → API integrations**; it starts with `whsec_`, and the whole string, prefix included, is the HS256 key).
The token needs `sub` (your user's id) and `exp` at most 24 hours ahead. See
[Signed-in visitors](./product/widgets.md#signed-in-visitors) for the rules.

| Call | Auth | Purpose | Success | Errors |
|---|---|---|---|---|
| `POST /api/conversations` with `identityToken` in the body (next to `widgetId`; `visitorId`, `metadata` and `campaignId` are optional) | none | Start a conversation as the verified user | `200` with the conversation; `visitorToken` is returned only here | `401 {"error":"Invalid or expired identity token."}` and no conversation is created |
| `POST /api/conversations/identity` `{ "widgetId", "jwtToken" }` | none | Verify a token and get the visitor record | `{ visitorId, externalId, email, name }` | `404` widget not found or inactive; `401 {"error":"Invalid or expired JWT."}`; `400` valid token but unusable (no `sub`, claims over 4,096 characters) |
| `POST /api/conversations/{id}/identity-token` `{ "identityToken" }` with the `X-Visitor-Token` header | visitor token | Attach an identity to a conversation already started anonymously | `{ verified: true, externalId }` | `400` missing token; `401` invalid or expired token; `409` the conversation already belongs to a different user |

A bad token never silently downgrades on the server: it is a `401`. The widget is being changed to fall back to an
anonymous chat with a console warning; check the widget's behaviour before relying on either.

## Insights

Topic, sentiment and outcome of finished conversations. See [Conversation Insights](./guides/CONVERSATION_INSIGHTS.md) for what the fields mean and how they are produced.

All three endpoints need the workspace permission `view_insights` (Owner and Admin roles) and are scoped to the workspace in the token. A workspace API key can hold it by being created with the `view_insights` scope (the creator must hold it too); a key or token without it gets `403`. 

**Plan gating.** The workspace's plan decides what is returned (see [Plans](./guides/CONVERSATION_INSIGHTS.md#plans)):

| Plan | Access |
|---|---|
| Free | All three endpoints return `403` with `code: "plan_upgrade_required"` |
| Starter | Outcomes, AI-resolved rate and sentiment over a 30-day window. `topics`, `categories` and `languages` are withheld, the per-conversation `topic`, `category`, `language`, `summary` and `confidence` are `null`, `category`/`topic`/`minConfidence` filters return `403`, and `export.csv` returns `403` |
| Growth, Enterprise | All fields, filters and the CSV export, over the plan's history-retention window (Growth 90 days, Enterprise 365 days) |

A plan error is `{ "error": "<text>", "code": "plan_upgrade_required", "plan": "<current plan>", "requiredPlan": "Starter" | "Growth" }`. `from` earlier than the window start is raised to it.

**Filters** (query parameters, all optional, shared by the three endpoints)

| Parameter | Type | Description |
|---|---|---|
| `from` | ISO 8601 date or date-time | Classified at or after this time. A date without a time (`2026-12-01`) is read as the start of that UTC day. |
| `to` | ISO 8601 date or date-time | Classified before this time. A date without a time is the whole UTC day, so `to=2026-12-01` includes the 1st (the bound becomes the start of the 2nd). Must not be earlier than `from` |
| `channel` | string | Conversation channel, such as `widget` |
| `category` | string | Exact category |
| `topic` | string | Exact topic |
| `sentiment` | string | `positive`, `neutral` or `negative` (any case) |
| `outcome` | string | `resolved_by_ai`, `resolved_by_agent`, `handed_off_unresolved`, `abandoned` or `spam_or_empty` (`ResolvedByAi` style also works) |
| `minConfidence` | number | 0 to 1 |

Date-only handling is in the code on branch `fix/reports-sweep-2026-12-08` (not merged when this was written). An invalid value returns `400` with `{ "error": "<reason>", "code": "invalid_filter" }`. An unknown `category` or `topic` is not an error; it just matches nothing.


### GET `/api/v1/insights/summary` — Auth Required (`view_insights`)

**Response `200 OK`**
```json
{
  "total": 412,
  "aiResolvedRate": 0.6375,
  "outcomes": [{ "key": "ResolvedByAi", "count": 255 }, { "key": "ResolvedByAgent", "count": 110 }],
  "sentiments": [{ "key": "Neutral", "count": 230 }, { "key": "Positive", "count": 120 }, { "key": "Negative", "count": 62 }],
  "categories": [{ "key": "billing", "count": 140 }],
  "topics": [{ "key": "refund status", "count": 48 }],
  "languages": [{ "key": "ar-EG", "count": 300 }, { "key": "en", "count": 112 }],
  "plan": "Growth",
  "locked": [],
  "lockedCounts": {},
  "windowDays": 90,
  "from": "2026-08-11T09:00:00Z"
}
```

Each list is sorted by count, highest first. `topics` holds the 20 most frequent. The example above is a Growth or Enterprise response. The response also carries the plan fields below; on Starter `categories`, `topics` and `languages` are `null` and named in `locked`:

```json
{
  "plan": "Starter",
  "locked": ["topics", "categories", "languages"],
  "lockedCounts": { "topics": 14, "categories": 5 },
  "windowDays": 30,
  "from": "2026-10-10T09:00:00Z"
}
```

On Growth and Enterprise `locked` is `[]` and `lockedCounts` is `{}`. `aiResolvedRate` is `ResolvedByAi` over all outcomes except `SpamOrEmpty`, rounded to four decimals, and `null` when there are none.


### GET `/api/v1/insights/conversations` — Auth Required (`view_insights`)

Classified conversations, newest `classifiedAt` first.

**Extra query parameters**

| Parameter | Type | Default | Description |
|---|---|---|---|
| `page` | integer | 1 | Page number, from 1 |
| `pageSize` | integer | 25 | 1 to 100; larger values are lowered to 100 |

**Response `200 OK`**
```json
{
  "total": 412,
  "page": 1,
  "pageSize": 25,
  "items": [
    {
      "conversationId": "7b1c0d2e-3f4a-4b5c-8d9e-0a1b2c3d4e5f",
      "topic": "refund status",
      "category": "billing",
      "sentiment": "Negative",
      "sentimentEnd": "Neutral",
      "outcome": "ResolvedByAgent",
      "language": "ar-EG",
      "summary": "The customer asked where their refund was; an agent confirmed it was sent.",
      "confidence": 0.92,
      "classifiedAt": "2026-11-09T10:14:03Z",
      "stale": false
    }
  ],
  "plan": "Growth",
  "locked": [],
  "windowDays": 90,
  "from": "2026-08-11T09:00:00Z"
}
```

On Starter, `topic`, `category`, `language`, `summary` and `confidence` are `null` and `locked` lists the withheld fields. `lockedCounts` is not part of this response.

Use `conversationId` with `GET /api/conversations/{id}` to read the full conversation.


### GET `/api/v1/insights/export.csv` — Auth Required (`view_insights`)

Growth and Enterprise only (Starter gets `403` `plan_upgrade_required`). The same rows as a CSV download named `conversation-insights.csv` (`text/csv; charset=utf-8`, with a byte-order mark), newest first, at most **10,000** rows. Narrow `from`/`to` to export more. Text fields that start with `=`, `+`, `-`, `@`, a tab or a carriage return are prefixed with `'` so spreadsheets do not run them as formulas. Columns are listed in [Conversation Insights](./guides/CONVERSATION_INSIGHTS.md#csv-export).

## Inbox and contacts

Labels, private notes, saved replies, contacts and notifications. Full guide, permissions and per-SDK examples: [Inbox and contacts API](./guides/INBOX_AND_CONTACTS.md). The workspace comes from the credential; none of these routes takes a workspace id. 

| Method and path | Permission | Notes |
|---|---|---|
| `GET` `/api/v1/conversation-labels` | `view_conversations` | `{ maxLabels, labels[] }` |
| `POST` `/api/v1/conversation-labels` | `manage_inbox_settings` | `{ name, color?, description? }`; 409 `label_name_taken`, `label_limit_reached` |
| `PUT` `DELETE` `/api/v1/conversation-labels/{id}` | `manage_inbox_settings` | |
| `GET` `PUT` `/api/v1/conversations/{id}/labels` | `view_conversations` | `PUT` body `{ labelIds[] }` replaces the set |
| `POST` `DELETE` `/api/v1/conversations/{id}/labels/{labelId}` | `view_conversations` | Returns the set |
| `GET` `POST` `/api/v1/conversations/{id}/notes` | `view_conversations` | `mentionedUserIds` |
| `PUT` `DELETE` `/api/v1/conversations/{id}/notes/{noteId}` | author (delete: or `manage_inbox_settings`) | 403 `note_not_author` |
| `GET` `/api/v1/canned-responses?search=` | `view_conversations` | `{ maxResponses, responses[] }` |
| `POST` `PUT` `DELETE` `/api/v1/canned-responses[/{id}]` | `manage_inbox_settings` | `{ shortCode, content }`; 409 `canned_response_short_code_taken` |
| `POST` `/api/conversations/{id}/unassign` | `view_conversations` | 409 if resolved or closed |
| `GET` `/api/v1/contacts` | `view_conversations` | `search`, `blocked`, `page`, `pageSize` (max 100) |
| `GET` `PATCH` `DELETE` `/api/v1/contacts/{id}` | read / `manage_contacts` | `DELETE` erases the contact and their conversations permanently |
| `POST` `/api/v1/contacts/{id}/block` `/unblock` | `manage_contacts` | |
| `GET` `POST` `PUT` `DELETE` `/api/v1/contacts/{id}/notes[/{noteId}]` | `view_conversations` | same author rules as conversation notes |
| `GET` `/api/v1/notifications`, `/unread-count`; `POST` `/{id}/read`, `/read-all` | signed-in member | per member |
| `GET` `/api/v1/team/mentionable` | `view_conversations` | |

## Knowledge base responses are snake_case

The `/api/v1/rag/*` routes (policy `ConfigureAi`, so the `configure_ai` scope for an API key) pass the AI service's
answer through unchanged, so their response bodies use snake_case field names, unlike most of this API, which is
camelCase. Requests that this API reads itself (for example `POST /api/v1/rag/documents/ingest` with `title`,
`content`, optional `source` and `kind`; `GET /api/v1/rag/search?query=...`) are validated first: a missing `title`,
`content` or `query` is `400 {"error":"... is required."}`. If the AI service cannot be reached the answer is
`502 {"error":"AI service unavailable."}`. The full route list is on the knowledge base page of the per-area reference.

## Webhooks

To receive Erghi's events on your server instead of polling, add a webhook endpoint. Events, the
payload envelope, signature verification and retries are described in
[Webhooks](./product/integrations.md#webhooks).

## Reply engine runtime

A reply engine lets your own AI agent write the assistant's replies. Setting one up is in the admin
app (it needs the `configure_ai` permission and an Enterprise plan; see [Billing](./product/billing.md)).
This section is the API your agent calls to answer. Every route needs an
[API key token](#api-key-token-for-your-backend) whose key has the **`agent:runtime`** scope (not in
a key's default scopes). A turn or conversation from another workspace answers `404 not_found`
rather than `403`, so ids cannot be probed. Bodies use snake_case.

Erghi sends your agent a **turn** (event type `turn.requested`, `api_version` `2026-11-22`) over the
engine's delivery mode. It carries `turn_id`, `sequence`, `engine_id`, `workspace_id`, `deadline_at`,
`is_test`, the `conversation` (`id`, `channel`, `widget_id`, `language`, `status`, `metadata`,
`verified_identity`, `visitor`, `summary`), the unanswered `messages`, the `history`, and a `reply`
object with the `url`, `typing_url`, `handoff_url` and `decline_url` to call. For a live-connection
engine the same payload arrives as the `TurnRequested` event on [`/hubs/agent-runtime`](#hubsagent-runtime-your-own-ai-agent).

| Route | Body | Response |
|---|---|---|
| `GET /api/v1/agent/turns/{turnId}` | none | `200` `{ turn_id, conversation_id, status, deadline_at, is_test, reply_count, close_reason }` |
| `POST /api/v1/agent/turns/{turnId}/replies` | `{ "idempotency_key": "…", "final": true, "messages": [{ "content": "…", "actions": [...] }], "handoff": { "reason": "…" } }` (1 to 5 messages; `final` defaults to `true`; `handoff` is optional) | `200` `{ turn_id, message_ids }` |
| `POST /api/v1/agent/turns/{turnId}/typing` | none | `204`. Shows the typing indicator and does not extend the deadline. |
| `POST /api/v1/agent/turns/{turnId}/handoff` | `{ "reason": "…" }` | `204` |
| `POST /api/v1/agent/turns/{turnId}/decline` | `{ "reason": "…" }` | `204` |
| `POST /api/v1/agent/conversations/{id}/take-back` | `{ "force": false }` | `204`. Hands a conversation held by a person back to your engine. |
| `POST /api/v1/agent/conversations/{id}/bot-messages` | `{ "idempotency_key": "…", "content": "…" }` | `200` `{ message_ids }`. A message outside a turn, only while your engine holds the conversation. |

`actions` are checked against the workspace's chat-action policy. Errors:

| Status and `code` | Meaning |
|---|---|
| `404 not_found` | No such turn or conversation in this workspace. |
| `409 turn_closed` | The turn is closed (answered, expired or declined). `reason` says why. |
| `409 turn_superseded` | A newer visitor message replaced this turn. |
| `409 handoff_unavailable` | Handing off to a person is turned off for this workspace. |
| `409 conversation_closed` | Take-back on a closed conversation; reopen it first. |
| `409 human_engaged` | A person already replied. Send `"force": true` to take it back anyway. `human_name` names them. |
| `409 not_held` | `bot-messages` when no engine holds the conversation. |
| `400 validation_failed` | The reply was rejected; `error` says why. |

## Real-time events

Erghi serves three SignalR hubs at `wss://api.erghi.ai`. Message and event payloads use camelCase
property names. The hubs are not part of the REST rate limits table above except `/hubs/*` without
sign-in (60 per IP per minute).

| Hub | Who connects | Auth |
|---|---|---|
| `/hubs/chat` | Teammate apps (the admin portal uses it) | Teammate access token in the `access_token` query parameter |
| `/hubs/visitor` | The chat widget, one conversation per connection | `conversationId` and `visitorToken` query parameters, no sign-in |
| `/hubs/agent-runtime` | Your own AI agent (a "live connection" reply engine) | An API key token with the `agent:runtime` scope, plus an `engineId` query parameter |

### `/hubs/chat` (teammates)

Pass the teammate's access token as the `access_token` query parameter (SignalR clients do this
for you with an access-token factory). The connection joins the groups its role entitles it to
when it connects. If the person's access to conversations changes, the server closes the
connection, so reconnect when it drops. An API-key token is refused on this hub with
`403 {"code": "api_key_not_allowed"}` (the API-key guard only lets keys reach endpoints with a named
permission policy, and `/hubs/chat` has none), so use [REST](#conversations) from a backend.

**Methods you call**

| Method | Arguments | What it does |
|---|---|---|
| `JoinConversation` | `conversationId` | Receive one conversation's events. |
| `LeaveConversation` | `conversationId` | Stop receiving them. |
| `SendTyping` | `conversationId` | Tell the visitor you're typing. |
| `SendMessage` | `conversationId`, `content` | Reply. |
| `MarkAsRead` | `conversationId`, `messageId` | Mark a message read. |
| `MarkConversationRead` | `conversationId` | Mark the whole conversation read. |
| `Heartbeat` | none | Keep your presence alive. Call it periodically while the tab is open. |
| `HeartbeatV2` | `lastActivityEpochMs` | Same, and reports your last keyboard or mouse activity as a timestamp (only a time, nothing else). Used only if the workspace turned on idle detection. |
| `AcceptOffer` | `offerId` | Take a chat that was offered to you (offer mode "ring"). Returns `{ "conversationId": "…" }`. |
| `DeclineOffer` | `offerId` | Pass the offered chat on to the next person. |

`AcceptOffer` and `DeclineOffer` fail with a hub error `"<code>: <message>"` when the offer is not
yours or no longer open.

**Events you receive**

| Event | When | Payload |
|---|---|---|
| `MessageReceived` | A new message in a conversation you joined | The message: `id`, `conversationId`, `sender`, `senderId`, `content`, `type`, `createdAt`, `isAI`, `aiModel`, sources, `attachments`, `source`, `actions`, `replyOrigin`, `replyEngineName`, `products` |
| `UserTyping` | A teammate is typing in a conversation you joined | `conversationId`, `userId`, `timestamp` |
| `AssistantTyping` | The AI assistant starts or stops typing | `conversationId`, `isTyping` |
| `MessageDraft` | An AI reply is streaming in | `conversationId`, `draftId`, `delta` |
| `MessageDraftEnd` | The streamed reply is complete and saved | `conversationId`, `draftId`, `messageIds` |
| `ConversationAssigned` | Assigned or reassigned | `conversationId`, `agentId`, `agentName`, `status` |
| `ConversationEscalated` | The assistant handed the conversation to your team | `conversationId`, `status`, `queuePosition`, `queuedAt` |
| `QueueUpdated` | The queue of conversations waiting for a person changed | `waitingCount`, `assignedCount`, `onlineAgentCount`, `averageWaitSeconds`, `agentLoads` (a list of `agentId`, `displayName`, `status`, `activeChats`, `maxConcurrentChats`; empty unless you can supervise) |
| `ConversationClosed` | Resolved or closed | `conversationId` |
| `ConversationInactivityWarning` | A conversation is about to close for inactivity | `conversationId`, `secondsUntilClose`, `warningBeforeCloseMinutes`, `closeAfterMinutes` |
| `ContextRequired` | The assistant needs context before it can continue | `conversationId` |
| `UnreadActivity` | Something new arrived; refetch your unread count | `conversationId` |
| `MessageRead`, `ConversationRead` | Messages were read | Who read what |
| `NotificationCreated` | You have a new notification, such as an @mention or an SLA warning | The notification |
| `AgentStatusChanged` | A teammate's availability changed (supervisors and the person themselves) | `workspaceId`, `agentId`, `state`, `legacyStatus`, `reasonId`, `reasonName`, `reasonColour`, `since`, `seq`, `source`, `previousState`, `changedByName`, `note` |
| `StatusChangedBySupervisor` | A supervisor changed your own status | Same payload as `AgentStatusChanged` |
| `ForceSignOut` | You were signed out of the work queue | Same payload as `AgentStatusChanged` |

### `/hubs/visitor` (the widget)

Connect with `?conversationId=<id>&visitorToken=<token>`, the token returned when the conversation
was created. The server refuses the connection when the token is wrong or the conversation is
already resolved or closed. The connection can receive `MessageReceived` (messages from the
assistant and people only, never the visitor's own), `ConversationAssigned` (with the status as the
visitor sees it), `ConversationClosed`, `AssistantTyping`, `MessageDraft`, `MessageDraftEnd` and
`ConversationInactivityWarning`. The only method is `Ping(conversationId)`, which tells Erghi the
visitor is still there. It always applies to the conversation the connection was opened for. Use the
[widget](./product/widgets.md) instead of building on this.

### `/hubs/agent-runtime` (your own AI agent)

This hub is how a [reply engine](#reply-engine-runtime) in "live connection" mode receives work. Connect
with an API key token that has the `agent:runtime` scope and `?engineId=<engine id>`. The engine
must be active, in live-connection mode and in the key's workspace; humans and visitors are refused,
as is a revoked or expired key. An engine has a connection limit (5 by default).

You receive `TurnRequested` (a request to write a reply, or a test ping), `TurnClaimed` and
`TurnClosed`. You call these methods; each answers `{ "ok": true, "messageIds": [...] }` or
`{ "ok": false, "code": "…", "error": "…", "reason": "…" }`, with codes such as `not_found`,
`turn_closed`, `turn_superseded`, `validation_failed`, `handoff_unavailable` and `human_engaged`:

| Method | Arguments | What it does |
|---|---|---|
| `Ack` | `turnId` | Claim the turn. The first ack wins. |
| `Typing` | `turnId` | Show the visitor that a reply is coming. |
| `ReplyDelta` | `turnId`, `streamId`, `delta` | Stream part of a reply. |
| `ReplyComplete` | `turnId`, `body`, optional `streamId` | Send the finished reply (`body` is the same object as the REST reply request). |
| `Handoff` | `turnId`, optional `reason` | Hand the conversation to a person. |
| `Decline` | `turnId`, optional `reason` | Decline the turn so Erghi falls back. |
| `TakeBack` | `conversationId`, optional `force` | Take a conversation back from a person. |
| `Resume` | `lastSequence` | After a reconnect, re-send open turns after that sequence (up to 100). |

## Errors

Every error is JSON with one envelope. The fields you can rely on:

- `error`: a sentence a person can read. Show this one.
- `message`: the same sentence (kept so a client that reads `message` works too).
- `code`: a stable snake_case machine code. Branch on this, never on the sentence. Every response has one, including `401`, `403`, `404`, `405` and `415`, which used to answer with an empty body.
- `errors`: on validation failures only, a map from camelCase field name to a list of messages.
- Extra camelCase fields for particular codes (`limit`, `maxBytes`, `requiredScope`, `retryAfter`, `humanName`, `correlationId`).

```json
{ "error": "Rate limit exceeded. Try again shortly.", "message": "Rate limit exceeded. Try again shortly.", "code": "rate_limited", "retryAfter": 12 }
```

A `429` from the gateway carries `code: "rate_limited"` and `retryAfter` (seconds, also sent as the `Retry-After` header).

**One exception: `POST /api/v1/auth/token`** keeps RFC 6749 so standard OAuth clients work. There `error` is the OAuth code (`invalid_client`, `invalid_request`, `unsupported_grant_type`), `error_description` is the sentence, and `message` and `code` repeat them.

The full list of codes is `scripts/error-codes.json` in this repository (generated from the platform's `ApiErrorCodes.cs`). An unknown code is not an error: treat it as the default for its HTTP status (`400 bad_request`, `401 unauthorized`, `402 payment_required`, `403 forbidden`, `404 not_found`, `405 method_not_allowed`, `409 conflict`, `413 payload_too_large`, `415 unsupported_media_type`, `422 unprocessable_entity`, `429 rate_limited`, `500 internal_error`, `502 bad_gateway`, `503 service_unavailable`).

### In the SDKs

Each SDK reads the envelope, the shapes older servers sent (`{ "error": "<code>", "message": "..." }`, ProblemDetails, GoTrue, upper-case billing codes) and an empty or non-JSON body (the status default code), so one release works against both. Where the SDK already had a `code`, it keeps its old meaning; the server's code is in the field below.

| SDK | Server `code` | Sentence | Field errors | Retry-after (429) |
|---|---|---|---|---|
| JavaScript | `err.errorCode` (`ErrorCodes`) | `err.message` | `err.errors` | `RateLimitError.retryAfter` |
| Python | `err.error_code` (`erghi.error_codes`) | `str(err)` | `err.errors` | `RateLimitError.retry_after` |
| .NET | `ex.ServerCode` (`ErrorCodes`) | `ex.Message` | `ex.Errors` | `RateLimitException.RetryAfter` |
| Angular | `parseApiError(err).code` (`ErrorCodes`) | `.message` | `.errors` | `.retryAfter` |
| Flutter | `e.code` (`ErghiErrorCodes`) | `e.message` | `e.errors` | `e.retryAfter` |
| Swift | `error.erghiAPIError?.code` (`ErghiErrorCodes`) | `.message` | `.errors` | `.retryAfter` |

```ts
try {
  await client.chat.getConversation(id);
} catch (err) {
  if (err instanceof ErghiError && err.errorCode === ErrorCodes.rateLimited) {
    // wait err.retryAfter seconds
  }
}
```

```python
try:
    await client.chat.get_conversation(conversation_id)
except ErghiError as err:
    if err.error_code == error_codes.RATE_LIMITED:
        ...  # wait err.retry_after seconds
```

```csharp
try { await client.Chat.GetConversationAsync(id); }
catch (ErghiException ex) when (ex.ServerCode == ErrorCodes.RateLimited) { /* wait ex.RetryAfter */ }
```

A rejected business rule:

```json
{ "error": "A label with this name already exists.", "code": "label_name_taken" }
```

**Validation failures** answer `400` with every problem listed. `errors` is a map from camelCase
field name to a list of messages, and `error` and `message` both hold the first message:

```json
{
  "error": "primaryColor must be a valid hex color (e.g. #fff or #ffffff).",
  "message": "primaryColor must be a valid hex color (e.g. #fff or #ffffff).",
  "code": "validation_failed",
  "errors": {
    "primaryColor": ["primaryColor must be a valid hex color (e.g. #fff or #ffffff)."],
    "name": ["Name is required."]
  }
}
```

The same body is used when the JSON itself cannot be read or a required field is missing (the
messages are plain sentences, without type names or parser positions), and when the database refuses
a value, for example text containing a NUL character or a value that is too long. In that last case
`errors` has one entry under an empty key.

**Server errors.** An unexpected failure answers `500` with a body that says nothing about the
cause. Quote the `correlationId` if you contact support:

```json
{ "error": "Something went wrong on our side. Please try again.", "code": "internal_error", "correlationId": "…" }
```

**Not signed in.** When the server cannot read the caller's identity from the token (for example a
missing `workspace_id` claim), it answers `401` with the envelope (`code: "unauthorized"` or a more specific code). A
request with no valid token at all is refused by the gateway or authentication layer; older servers
sent an empty body there, so a client should fall back to the status default code.

**Workspace access.** Before a request reaches its route, the server checks the caller's membership
of the workspace named by the `X-Workspace-Id` header, the `X-Account-Id` header, or (with no
header) the token's `workspace_id` claim. Two `403` answers come from that check, both with `error`
and `message` set to the same sentence and a `code`:

| `code` | Meaning |
|---|---|
| `workspace_access_revoked` | The caller has no active access to that workspace. The answer is the same whether the member was suspended or removed, or never belonged, so it does not reveal whether a workspace has such a member. |
| `workspace_invite_pending` | The caller has an invitation to that workspace that they have not accepted yet. Accept it first. Only the caller's own invitation is revealed this way. |

Exceptions: `GET /api/v1/accounts/workspaces` (the caller's own workspace list) is let through so a
removed user can find another workspace to switch to, and the invitation-accept and SSO-completion
calls skip the check. API-key and other machine tokens are not checked against a membership row on
the token-claim path. The same middleware can also answer `403` with a single-sign-on code when the workspace requires SSO.

These codes are in the code on branch `sweep-backend-pending`, which was not merged when this was
written; check that `workspace_invite_pending` is live before relying on it.

Other codes you may see include `plan_upgrade_required` (`403`), `insufficient_scope` (`403`, with
`requiredScope`), `mfa_enrollment_required` and `mfa_required` (`403`, see
[Two-factor authentication](#two-factor-authentication)), and `invalid_report_query` (`400`).

| Status | Meaning |
|---|---|
| `400` | The request is invalid. |
| `401` | The token is missing, invalid or expired. |
| `402` | A plan limit was reached, such as the monthly conversations. |
| `403` | The token's role, permissions, API key scopes or plan don't allow this. A plan error has `"code": "plan_upgrade_required"`. |
| `404` | Not found, or it belongs to another workspace. |
| `409` | It conflicts with the current state, such as a name that is already taken. |
| `429` | Too many requests. Wait for the `Retry-After` seconds. |
| `5xx` | Something went wrong on our side. Try again; if it keeps happening, email [support@erghi.ai](mailto:support@erghi.ai). |
