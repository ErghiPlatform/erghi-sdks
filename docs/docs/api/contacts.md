---
title: Contacts API
description: Routes for reading, editing, blocking, merging and erasing contacts, and for contact notes.
---

# Contacts API

Checked against `ContactsController`, `ApiClientContactsController` and `ContactMergeController` on 2026-12-08.
A contact is a visitor record with a name, email, phone and external id. Contact details are personal data. Field
names are camelCase.

## Two ways in

| Surface | Who | Access |
|---|---|---|
| `/api/v1/agent/contacts` | An API key | `contacts:read` to list and read, `contacts:write` to edit. Neither scope is on by default. Every read and edit is written to the audit log (the fields changed, never their values) |
| `/api/v1/contacts` | A signed-in teammate | `view_conversations` to read, `manage_contacts` to change. Not available to API keys. A teammate whose scope is limited to a team or their own conversations sees only contacts who have a conversation in that scope; any other id answers `404` |

## API-key routes

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/agent/contacts?search=&page=&pageSize=` | none | `{ items, total, page, pageSize }`; `pageSize` 1 to 100 (default 25), `page` from 1 | `403` without the scope |
| `GET /api/v1/agent/contacts/{id}` | none | contact detail | `404` |
| `PATCH /api/v1/agent/contacts/{id}` | `{ name?, email?, phone? }` | the updated contact detail | `404` |

On `PATCH`, a field you leave out (or send as `null`) is unchanged, and an empty string clears it. Phone numbers are
normalised to Latin digits. Blocking, merging and erasing stay with people.

## Teammate routes

| Route | Permission | Body | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/contacts?search=&blocked=&page=&pageSize=` | `view_conversations` | none | `{ items, total, page, pageSize }`; `blocked=true` or `false` filters | |
| `GET /api/v1/contacts/{id}` | `view_conversations` | none | contact detail | `404` |
| `PATCH /api/v1/contacts/{id}` | `manage_contacts` | `{ name?, email?, phone? }` | contact detail | `404` |
| `POST /api/v1/contacts/{id}/block` | `manage_contacts` | none | `204`. A blocked contact's messages are dropped | `404` |
| `POST /api/v1/contacts/{id}/unblock` | `manage_contacts` | none | `204` | `404` |
| `DELETE /api/v1/contacts/{id}` | `manage_contacts` | none | `{ conversationsDeleted, messagesDeleted }`. **Permanent**: erases the contact and every conversation of theirs, and is recorded in the audit log | `404`; `403 contact_out_of_scope` when the contact also has conversations you cannot see |
| `GET /api/v1/contacts/merge-suggestions` | `manage_contacts` | none | suggested duplicate pairs | `403 contact_out_of_scope` unless you can see all conversations |
| `POST /api/v1/contacts/{id}/merge` | `manage_contacts` | `{ sourceContactId }` | `{ contactId, mergedContactId }`; the source contact no longer exists afterwards | `404`; `400 merge_same_contact`; `409 merge_conflicting_identities` (both contacts already have an account on the same channel); `403 contact_out_of_scope` unless you can see all conversations |
| `POST /api/v1/contacts/merge-dismissals` | `manage_contacts` | `{ contactAId, contactBId }` | `204`; hides that pair from the suggestions | `404`; `400 merge_same_contact`; `403 contact_out_of_scope` |

`search` matches name, email, phone or external id, case-insensitively, using up to the first 100 characters.
`page` is capped at 10,000.

## Contact notes

Notes are internal and never shown to the contact. They need `view_conversations`, and a real teammate (an API key
cannot write notes: `403 member_required`).

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/contacts/{id}/notes` | none | array of notes, oldest first | `404` |
| `POST /api/v1/contacts/{id}/notes` | `{ content }` | `201` note | `404`; `409 note_limit_reached` (500 per contact) |
| `PUT /api/v1/contacts/{id}/notes/{noteId}` | `{ content }` | note | `403 note_not_author` (only the author edits); `404` |
| `DELETE /api/v1/contacts/{id}/notes/{noteId}` | none | `204` | `403 note_not_author` (the author, or someone with `manage_contacts`); `404` |

## Objects

Contact in a list: `{ id, name, email, phone, externalId, firstSeenAt, lastSeenAt, blocked, conversationCount }`.

Contact detail: `{ id, name, email, phone, externalId, locale, firstSeenAt, lastSeenAt, blocked, blockedAt, conversations }`,
where `conversations` holds up to the 200 most recent as `{ id, channel, status, startedAt, closedAt, assignedAgentId }`
(`status` in lower case).

Note: `{ id, contactId, authorId, authorName, content, createdAt, updatedAt, canEdit, canDelete }`.

Limits: a note is at most 5,000 characters; a name 100, an email 255 (and must be a valid address), a phone number 50 (4 to 20 digits, with an optional leading `+` and the usual separators). A rejected value is a `400 validation_failed`.

Contact webhook events (`contact.created`, `contact.updated`, `contact.merged`, `contact.blocked`,
`contact.unblocked`, `contact.deleted`) are listed under [Webhooks](../product/integrations.md#webhooks).
