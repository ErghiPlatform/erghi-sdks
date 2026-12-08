---
title: Macros and saved replies API
description: Saved replies (canned responses) and macros, the multi-step actions an agent can apply to a conversation.
---

# Macros and saved replies API

Checked against `CannedResponsesController` and `MacrosController` on 2026-12-08.

## Saved replies

Base path `/api/v1/canned-responses`. Reading needs `view_conversations` or `manage_inbox_settings`;
creating, changing and deleting need `manage_inbox_settings`.

| Route | Notes |
|---|---|
| `GET /api/v1/canned-responses?search=` | `{ "maxResponses": 500, "responses": [...] }`, ordered by short code. `search` (cut to 100 characters) matches a short code that starts with it or content that contains it. |
| `POST /api/v1/canned-responses` | Body `{ shortCode, content }`. |
| `PUT /api/v1/canned-responses/{id}` | Same body. `404` if missing. |
| `DELETE /api/v1/canned-responses/{id}` | `404` if missing. |

Limits: 500 saved replies per workspace, a short code of at most 40 characters (it is normalised before it
is stored and compared), content of at most 4,000. Errors: `409 canned_response_limit_reached`,
`409 canned_response_short_code_taken`, `400 validation_failed`.

## Macros

A macro is a named list of actions applied to one conversation. Base path `/api/v1`, needs
`view_conversations`. Macros belong to people: a call whose token has no member user id is refused with
`403 member_required` on create and apply (whether an API key is treated that way was not tested).

| Route | Notes |
|---|---|
| `GET /api/v1/macros` | Shared macros plus your own personal ones, ordered by name. |
| `POST /api/v1/macros` | Body `{ name, shared, actions: [...] }`. |
| `PUT /api/v1/macros/{id}` | Same body. |
| `DELETE /api/v1/macros/{id}` | |
| `POST /api/v1/conversations/{conversationId}/macros/{macroId}/apply` | Runs the actions. Returns `{ id, status, priority, snoozedUntil, assignedAgentId, sentMessageId, warning }`. |

Creating or changing a **shared** macro, or changing someone else's, needs `manage_inbox_settings`
(`403 manage_inbox_settings_required`). A macro you cannot see is `404`.

Action types (`type`): `add_label`, `remove_label`, `assign`, `unassign`, `set_status`, `set_priority`,
`snooze`, `add_note`, `send_canned_reply`, `set_team`. Each type takes its own field (`labelId`, `userId`,
`status`, `priority`, and so on).

Limits: a name of at most 100 characters, 1 to 20 actions, a note of at most 5,000 characters, 300 shared
macros per workspace and 50 personal macros per person. Errors: `409 macro_limit_reached`,
`404 macro_not_found`, and `400` with `label_not_found`, `canned_response_not_found` or
`assignee_not_member` when an action points at something that is not in this workspace.

## Not verified in this pass

- The field each action type takes beyond the ones named above, and the allowed `status`, `snooze`
  and team fields.
- How `apply` reports a failure inside the workflow (it returns the workflow's own error).
