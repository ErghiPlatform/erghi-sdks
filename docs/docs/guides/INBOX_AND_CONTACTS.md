---
title: Inbox and contacts API
description: "Labels, private notes, saved replies, contacts and notifications from the server-side SDKs: who can call each one and what an API key can do."
---

# Inbox and contacts API

These are the working tools of the shared inbox: conversation **labels**, private **notes** on a
conversation or a contact, **saved replies**, the **contacts** list and in-app **notifications**.
They are workspace operations. Call them from your server with a signed-in teammate's access token, never from a visitor's browser: the widget and the visitor-side SDK
surface do not expose them, and the workspace always comes from the credential, never from a
parameter you pass.

## Who can call what

| Call | Permission |
|---|---|
| List labels, saved replies, notes, contacts; read a conversation's labels; put labels on a conversation; write notes | `view_conversations` |
| Create, update, delete a label or a saved reply | `manage_inbox_settings` |
| Update, block, unblock, erase a contact | `manage_contacts` |

**With an API key.** A workspace API key can't hold `view_conversations` or `manage_contacts`, so
the member routes below answer `403` to a key. A key works conversations through the
[`/api/v1/agent/` routes](./CLIENT_CREDENTIALS_INTEGRATION.md#what-a-key-can-call) instead (notes and
labels with `chat:read` / `chat:write`, contacts with `contacts:read` / `contacts:write`), and can
create and edit labels and saved replies with `manage_inbox_settings`. Blocking and erasing
contacts and notifications always need a signed-in teammate's token. The examples below use a
teammate's token.

Other limits:

- Only the author can edit a note (`note_not_author`); the author, or someone with
  `manage_inbox_settings` (`manage_contacts` for contact notes), can delete it.
- **Notifications belong to a person**, so they only make sense with a member's access token.

Errors use the SDK's usual error types. The server's `code` (for example `label_name_taken`,
`label_limit_reached`, `canned_response_short_code_taken`, `note_limit_reached`) is in the error
body.

## Erasing a contact is permanent

`erase` deletes the contact and every conversation and message that belongs to them (a GDPR
erasure). It cannot be undone. The server records who did it in the security audit log, without any
personal data.

## Examples

### JavaScript / TypeScript

```ts
import { ErghiClient } from '@erghi-ai/sdk';

// Use a teammate's access token: API keys cannot hold these permissions.
const erghi = new ErghiClient({ apiUrl: 'https://api.erghi.ai', accessToken: process.env.ERGHI_ACCESS_TOKEN });

const { labels } = await erghi.inbox.listLabels();
const vip = await erghi.inbox.createLabel({ name: 'VIP', color: '#d97706' });
await erghi.inbox.addConversationLabel(conversationId, vip.id);

const replies = await erghi.inbox.listCannedResponses('refund');
await erghi.inbox.createCannedResponse({ shortCode: 'hi', content: 'Hello! How can I help?' });

await erghi.inbox.createNote(conversationId, { content: 'Called back, waiting on finance.' });

// Contacts
const page = await erghi.contacts.list({ search: 'ann', pageSize: 20 });
await erghi.contacts.block(page.items[0].id);
```

### Python

```python
import os
from erghi import ErghiClient

client = ErghiClient(
    api_url="https://api.erghi.ai",
    access_token=os.environ["ERGHI_ACCESS_TOKEN"],
)

labels = await client.inbox.list_labels()
vip = await client.inbox.create_label("VIP", color="#d97706")
await client.inbox.add_conversation_label(conversation_id, vip.id)

replies = await client.inbox.list_canned_responses("refund")
await client.inbox.create_canned_response("hi", "Hello! How can I help?")

# Contacts
page = await client.contacts.list(search="ann", page_size=20)
await client.contacts.block(page.items[0].id)
```

### .NET

```csharp
using Erghi.SDK;

var client = new ErghiClient(new ErghiConfig
{
    ApiUrl = "https://api.erghi.ai",
    AccessToken = Environment.GetEnvironmentVariable("ERGHI_ACCESS_TOKEN"),
});

var labels = await client.Inbox.ListLabelsAsync();
var vip = await client.Inbox.CreateLabelAsync("VIP", "#d97706");
await client.Inbox.AddConversationLabelAsync(conversationId, vip.Id);

var replies = await client.Inbox.ListCannedResponsesAsync("refund");
await client.Inbox.CreateCannedResponseAsync("hi", "Hello! How can I help?");

// Contacts
var page = await client.Contacts.ListAsync(search: "ann", pageSize: 20);
await client.Contacts.BlockAsync(page.Items[0].Id);
```

### Flutter / Dart

```dart
final erghi = ErghiClient(
  config: ErghiConfig(apiUrl: 'https://api.erghi.ai'),
);
erghi.auth.setTokens(accessToken: accessToken);

final labels = await erghi.inbox.listLabels();
final vip = await erghi.inbox.createLabel('VIP', color: '#d97706');
await erghi.inbox.addConversationLabel(conversationId, vip.id);

final replies = await erghi.inbox.listCannedResponses(search: 'refund');
await erghi.inbox.createCannedResponse('hi', 'Hello! How can I help?');

// Contacts
final page = await erghi.contacts.list(search: 'ann', pageSize: 20);
await erghi.contacts.block(page.items.first.id);
```

### Swift

```swift
let erghi = ErghiClient(
    config: ErghiConfig(apiURL: URL(string: "https://api.erghi.ai")!)
)
erghi.auth.setTokens(accessToken: accessToken, refreshToken: nil)

let labels = try await erghi.inbox.listLabels()
let vip = try await erghi.inbox.createLabel(name: "VIP", color: "#d97706")
_ = try await erghi.inbox.addConversationLabel(conversationId: conversationId, labelId: vip.id)

let replies = try await erghi.inbox.listCannedResponses(search: "refund")
_ = try await erghi.inbox.createCannedResponse(shortCode: "hi", content: "Hello! How can I help?")

// Contacts
let page = try await erghi.contacts.list(search: "ann", pageSize: 20)
try await erghi.contacts.block(id: page.items[0].id)
```

The React and Angular packages do not include these calls. Use the
JavaScript client from your server instead.

## HTTP reference

| Method and path | Notes |
|---|---|
| `GET /api/v1/conversation-labels` | `{ maxLabels, labels[] }` |
| `POST /api/v1/conversation-labels` | `{ name, color?, description? }` |
| `PUT` / `DELETE /api/v1/conversation-labels/{id}` | |
| `GET` / `PUT /api/v1/conversations/{id}/labels` | `PUT` body `{ labelIds[] }` replaces the set |
| `POST` / `DELETE /api/v1/conversations/{id}/labels/{labelId}` | Add or remove one; returns the set |
| `GET` / `POST /api/v1/conversations/{id}/notes` | Create body `{ content, mentionedUserIds? }` (`mentionedUserIds`) |
| `PUT` / `DELETE /api/v1/conversations/{id}/notes/{noteId}` | |
| `GET /api/v1/canned-responses?search=` | `{ maxResponses, responses[] }` |
| `POST /api/v1/canned-responses`, `PUT` / `DELETE .../{id}` | `{ shortCode, content }` |
| `POST /api/conversations/{id}/unassign` | Back to the queue; 409 if resolved or closed |
| `GET /api/v1/contacts?search=&blocked=&page=&pageSize=` | `pageSize` up to 100 |
| `GET` / `PATCH` / `DELETE /api/v1/contacts/{id}` | `PATCH` body `{ name?, email?, phone? }`: omitted is unchanged, empty string clears. `DELETE` erases |
| `POST /api/v1/contacts/{id}/block` and `/unblock` | |
| `GET` / `POST /api/v1/contacts/{id}/notes`, `PUT` / `DELETE .../{noteId}` | |
| `GET /api/v1/notifications?unreadOnly=&limit=` | Plus `GET .../unread-count`, `POST .../{id}/read`, `POST .../read-all` |
| `GET /api/v1/team/mentionable` | Teammates you can `@mention` |
