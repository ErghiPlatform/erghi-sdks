---
description: Create a workspace API key and exchange its client ID and secret for a short-lived bearer token, so a backend, script or AI assistant can call the Erghi API.
---

# API keys (client credentials)

A workspace API key lets a backend service, script or AI assistant call Erghi without a user's login. It uses the OAuth2 **client credentials** flow: you exchange a client ID and secret for a short-lived bearer token.

:::tip
To set up a workspace from Claude, Cursor or another AI assistant, you don't need to call this API yourself. Use the [Erghi MCP server](./MCP_SERVER.md).
:::

API keys are part of the **Growth** and **Enterprise** plans. On other plans, creating a key returns `403` with `code: "plan_api_access_required"`.

## Create a key

The easiest way is the admin app: **Deploy → Agent API keys → Create key**. Copy the secret when it is shown; it isn't shown again and the server stores only a hash.

You can also use the API, signed in as a user with the **Manage integrations** permission. The key is created in that user's current workspace.

```http
POST /api/v1/auth/keys
Authorization: Bearer <user token>
Content-Type: application/json

{
  "name": "Support inbox sync",
  "scopes": ["chat:read", "chat:write"],
  "expiresInDays": 90
}
```

`201 Created`:

```json
{
  "clientId": "cf_client_live_3f1c…",
  "clientSecret": "cf_secret_live_9a7e…",
  "name": "Support inbox sync",
  "createdAt": "2026-11-02T10:00:00Z",
  "expiresAt": "2027-01-31T10:00:00Z",
  "scopes": ["chat:read", "chat:write"]
}
```

- `scopes` defaults to `["chat:read", "chat:write"]` when it's left out. An unknown scope returns `400 invalid_scope`.
- You can't give a key a scope you don't have yourself (`403 scope_exceeds_creator`).
- Scopes can't be changed after the key is created. To change them, create a new key, move your integration to it, then revoke the old one.
- `expiresInDays` is optional in the API. If you leave it out, the key never expires. The admin app's create form is different: it pre-fills 90 days (allowed 1 to 3650), and you must clear the field to make a key that never expires.

### Scopes

| Scope | Allows |
|---|---|
| `chat:read` | Read conversations and messages, their notes and labels, and the inbox's labels, teams, members and shared macros |
| `chat:write` | Work a conversation the way an agent does: reply, resolve and reopen, private notes, labels, snooze, priority, team, assignment, bulk actions, shared macros and the reply copilot |
| `contacts:read` | Read contacts. Contact details are personal data, so this is never on by default, and every read is recorded in the audit log |
| `contacts:write` | Edit a contact's name, email and phone. Blocking and erasing contacts stay with people |
| `configure_ai` | Assistant model and persona, knowledge base and website crawls, channels, action policies |
| `manage_workspace_identity` | Company name, colours, widget theme, legal and support links |
| `manage_widgets` | Create, configure and deactivate widgets and their campaigns, and get the embed code |
| `manage_integrations` | Connect your APIs from OpenAPI documents, write instructions for each endpoint, test them and switch them on or off. Not their credentials |
| `manage_inbox_settings` | Labels, saved replies, teams, routing, business hours, SLA policies, automations and the satisfaction survey |
| `manage_workforce` | Agent status, away reasons, routing skills and profiles |
| `moderate_social` | Moderate public comments on your Facebook Page and Instagram account |
| `view_audit_logs` | Read the audit log |
| `view_insights` | Read [conversation insights](./CONVERSATION_INSIGHTS.md) and reports. Plan-gated, and the CSV export includes conversation summaries, so treat the key as sensitive |
| `agent:runtime` | Lets your own AI agent answer visitors when you use **Bring your own agent** (Enterprise). Only someone who can configure the AI can grant it |

You can only give a key permissions you have yourself (otherwise `403 scope_exceeds_creator`). Billing, team members, API keys, integration credentials, the widget secret and account deletion always stay with people and can't be given to a key.

### List and revoke keys

```http
GET /api/v1/auth/keys
Authorization: Bearer <user token>
```

Returns each key's `id`, `clientId`, `name`, `createdAt`, `expiresAt`, `isActive` and `scopes`. Secrets are never returned.

```http
DELETE /api/v1/auth/keys/{id}
Authorization: Bearer <user token>
```

Returns `204 No Content`. Revocation takes effect within about 30 seconds, including tokens that were already issued.

Creating and revoking keys is recorded in the workspace audit log.

## Get a token

```http
POST /api/v1/auth/token
Content-Type: application/json

{
  "grant_type": "client_credentials",
  "client_id": "cf_client_live_3f1c…",
  "client_secret": "cf_secret_live_9a7e…"
}
```

The endpoint also accepts `application/x-www-form-urlencoded` (the standard OAuth form post). Response:

```json
{
  "access_token": "eyJhbGciOi…",
  "token_type": "Bearer",
  "expires_in": 7200
}
```

Send the token as `Authorization: Bearer <access_token>`. It is scoped to the key's workspace, so no workspace header is needed. Request a new one before it expires; the SDKs below do this for you.

## What a key can call

Keys are closed by default. A key can reach:

- **Conversation endpoints for keys** under `/api/v1/agent/`. The workspace comes from the key; an id from another workspace answers `404`. Text replies only, no attachments. The SDKs call these when you give them a client ID and secret.

  | Method and path | Scope |
  |---|---|
  | `GET /api/v1/agent/conversations`, `GET .../{id}`, `GET .../{id}/messages` | `chat:read` |
  | `GET /api/v1/agent/inbox` | `chat:read` |
  | `GET /api/v1/agent/conversations/{id}/notes`, `GET .../{id}/labels` | `chat:read` |
  | `POST /api/v1/agent/conversations/{id}/messages` (reply), `POST .../{id}/close` (resolve), `POST .../{id}/reopen` | `chat:write` |
  | `POST .../{id}/notes`; `POST` / `DELETE .../{id}/labels/{labelId}` | `chat:write` |
  | `POST` / `DELETE .../{id}/snooze`; `PUT .../{id}/priority`; `PUT .../{id}/team` | `chat:write` |
  | `POST .../{id}/assign`, `POST .../{id}/unassign`, `POST /api/v1/agent/conversations/bulk` | `chat:write` |
  | `POST .../{id}/macros/{macroId}/apply`, `POST .../{id}/copilot` | `chat:write` |
  | `GET /api/v1/agent/contacts`, `GET .../{id}` | `contacts:read` |
  | `PATCH /api/v1/agent/contacts/{id}` | `contacts:write` |
- **The MCP endpoint** (`/api/mcp`) for the same conversation actions from an MCP client. Any MCP client library can connect to it with the bearer token.
- **Setup endpoints opened to a scope**: branding and assistant persona, AI settings, the knowledge base and crawls, channels, action policies, widgets and campaigns, integrations, inbox settings, workforce, social comments, insights and the audit log. The [MCP server's source](https://github.com/ErghiPlatform/erghi-mcp/blob/main/internal/tools/catalog.go) lists the exact paths it uses.

Everything else, including the member REST endpoints such as `/api/conversations`, returns `403` to a key (use `/api/v1/agent/conversations` instead). Those endpoints are for signed-in users of the admin app.

Every change made through a key is checked against its scopes and recorded in the audit log under the key's client ID.

## Using the SDKs

The JavaScript, Python, .NET, Flutter and Swift SDKs accept a client ID and secret instead of a user token. They exchange them for a token, cache it and renew it automatically. For example, in JavaScript:

```typescript
import { ErghiClient } from '@erghi-ai/sdk';

const client = new ErghiClient({
  apiUrl: 'https://api.erghi.ai',
  clientId: process.env.ERGHI_CLIENT_ID,
  clientSecret: process.env.ERGHI_CLIENT_SECRET,
});
```

Only call endpoints a key can reach (see above). With a client ID and secret, the SDKs' conversation methods (list, get, messages, send, close) use `/api/v1/agent/conversations` and need `chat:read` / `chat:write`. Sending attachments, marking messages read, blocking or erasing contacts and notifications need a signed-in teammate's token.

Keep the secret on your server. Never ship it to a browser or mobile app.
