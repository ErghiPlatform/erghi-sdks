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

The response holds an `access_token` and a `refresh_token`. If the account uses two-factor
authentication, the token only becomes usable after the authenticator code is verified, so for
unattended automation use an API key instead.

## Rate limits

Limits are counted per minute, per signed-in user or API key (per IP address for visitors).

| Requests | Limit per minute |
|---|---|
| Most endpoints | 300 |
| Visitor chat endpoints (`/api/conversations/*`, `/api/widgets/*`, `/hubs/*`) without sign-in | 60 per IP |
| Sign-in and token requests | 10 |
| Bulk actions (`/api/v1/conversations/bulk`, applying a macro) | 20 |
| MCP endpoint (`/api/mcp`) | 30 |
| Satisfaction survey links | 20 per IP |
| Workspace sign-up and the contact form | 5 per IP |

Over the limit you get `429 Too Many Requests` with a `Retry-After` header giving the seconds until
you can try again.

## Pagination

Conversation and message lists take `page` (from 1) and `limit` and return:

```json
{ "data": [ … ], "total": 120, "page": 1, "limit": 50, "totalPages": 3 }
```

Contacts use `page` and `pageSize` (up to 100) instead.

## Conversations

With a **teammate token**, use the routes below. With an **API key**, use the matching
[`/api/v1/agent/conversations`](./guides/CLIENT_CREDENTIALS_INTEGRATION.md#what-a-key-can-call)
routes; these ones answer `403` to a key.

A teammate only sees the conversations their permissions allow (all, their teams', or their own).

| Method and path | What it does |
|---|---|
| `GET /api/conversations` | List conversations. Query: `page`, `limit` (default 50), `status`, `widgetId`. |
| `GET /api/conversations/{id}` | One conversation. |
| `GET /api/conversations/{id}/messages` | Its messages, paginated. |
| `POST /api/conversations/{id}/messages` | Reply. Body: `{ "content": "…" }`. |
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
  "metadata": { },
  "queuedAt": null,
  "queuePosition": null,
  "messageCount": 4,
  "lastMessage": { "content": "Thanks!", "timestamp": "2026-12-01T10:04:00Z" },
  "isRead": true
}
```

`status` is one of `Open`, `Assigned`, `Queued` (waiting for a person), `Resolved` or `Closed`.

**Message**

```json
{
  "id": "…",
  "conversationId": "…",
  "sender": "visitor",
  "senderId": null,
  "type": "Text",
  "content": "Where is my order?",
  "attachments": null,
  "createdAt": "2026-12-01T10:00:00Z",
  "readAt": null,
  "isAI": false,
  "replyToMessageId": null
}
```

`sender` is `visitor`, `agent` or `bot` (the AI assistant), and `isAI` is `true` on AI replies. `type`
is `Text`, `Image`, `File` or `System`.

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
| `from` | ISO 8601 date-time | Classified at or after this time |
| `to` | ISO 8601 date-time | Classified before this time. Must not be earlier than `from` |
| `channel` | string | Conversation channel, such as `widget` |
| `category` | string | Exact category |
| `topic` | string | Exact topic |
| `sentiment` | string | `positive`, `neutral` or `negative` (any case) |
| `outcome` | string | `resolved_by_ai`, `resolved_by_agent`, `handed_off_unresolved`, `abandoned` or `spam_or_empty` (`ResolvedByAi` style also works) |
| `minConfidence` | number | 0 to 1 |

An invalid value returns `400` with `{ "error": "<reason>", "code": "invalid_filter" }`. An unknown `category` or `topic` is not an error; it just matches nothing.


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

## Webhooks

To receive Erghi's events on your server instead of polling, add a webhook endpoint. Events, the
payload envelope, signature verification and retries are described in
[Webhooks](./product/integrations.md#webhooks).

## Real-time events

Teammate apps get live updates from the SignalR hub at `wss://api.erghi.ai/hubs/chat`. Pass the
teammate's access token as the `access_token` query parameter (SignalR clients do this for you with
an access-token factory). The SDKs with real-time support connect and reconnect for you.

**Methods you call**

| Method | Arguments | What it does |
|---|---|---|
| `JoinConversation` | `conversationId` | Receive one conversation's events. |
| `LeaveConversation` | `conversationId` | Stop receiving them. |
| `SendTyping` | `conversationId` | Tell the visitor you're typing. |
| `SendMessage` | `conversationId`, `content` | Reply. |
| `MarkAsRead` | `conversationId`, `messageId` | Mark a message read. |
| `MarkConversationRead` | `conversationId` | Mark the whole conversation read. |

**Events you receive**

| Event | When |
|---|---|
| `MessageReceived` | A new message in a conversation you can see. |
| `UserTyping` | Someone is typing in a conversation you joined. |
| `ConversationAssigned` | A conversation was assigned or reassigned. |
| `ConversationEscalated` | The assistant handed a conversation to your team. |
| `QueueUpdated` | The queue of conversations waiting for a person changed. |
| `ConversationClosed` | A conversation was resolved or closed. |
| `MessageRead`, `ConversationRead` | Messages were read. |
| `NotificationCreated` | You have a new notification, such as an @mention. |

## Errors

Errors come back as JSON with a human-readable `error` and, where there is one, a machine-readable
`code`:

```json
{ "error": "A label with this name already exists.", "code": "label_name_taken" }
```

A request that fails validation answers `400` with every problem listed:

```json
{
  "error": "primaryColor must be a valid hex color (e.g. #fff or #ffffff).",
  "message": "primaryColor must be a valid hex color (e.g. #fff or #ffffff).",
  "code": "validation_failed",
  "errors": { "primaryColor": ["primaryColor must be a valid hex color (e.g. #fff or #ffffff)."] }
}
```

| Status | Meaning |
|---|---|
| `400` | The request is invalid. |
| `401` | The token is missing, invalid or expired. |
| `402` | A plan limit was reached, such as the monthly conversations. |
| `403` | The token's role, permissions, API key scopes or plan don't allow this. A plan error has `"code": "plan_upgrade_required"`. |
| `404` | Not found, or it belongs to another workspace. |
| `409` | It conflicts with the current state, such as a name that is already taken. |
| `429` | Too many requests. Wait for the `Retry-After` seconds. |
| `5xx` | Something went wrong on our side. Try again; if it keeps happening, email [hello@erghi.ai](mailto:hello@erghi.ai). |
