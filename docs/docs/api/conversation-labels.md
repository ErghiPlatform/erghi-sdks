---
title: Conversation labels API
description: Create labels and put them on conversations.
---

# Conversation labels API

Checked against `ConversationLabelsController` on 2026-12-08.

## Label routes

Base path `/api/v1/conversation-labels`. Reading needs `view_conversations` or `manage_inbox_settings`;
every change needs `manage_inbox_settings`.

| Route | Notes |
|---|---|
| `GET /api/v1/conversation-labels` | `{ "maxLabels": 200, "labels": [...] }`, ordered by name. |
| `POST /api/v1/conversation-labels` | Body `{ name, color?, description? }`. `201` with the label. |
| `PUT /api/v1/conversation-labels/{id}` | Same body. `404` if the label does not exist. |
| `DELETE /api/v1/conversation-labels/{id}` | `404` if the label does not exist. |

Limits: at most 200 labels per workspace, a name of at most 50 characters, a description of at most 200,
and `color` blank or a hex colour. Errors: `409 label_limit_reached`, `409 label_name_taken`, and
`400 validation_failed` for a bad body.

## Labels on a conversation

Base path `/api/v1/conversations/{conversationId}/labels`, needs `view_conversations`. A conversation that
does not exist in your workspace is `404`.

| Route | Notes |
|---|---|
| `GET` | The conversation's labels. |
| `PUT` | Body `{ "labelIds": ["..."] }` replaces the whole set. `404 label_not_found` if any id is not a label of this workspace; `409 labels_changed` if the labels changed while the call ran (reload and retry). |
| `POST /{labelId}` | Add one label. `404 label_not_found`. |
| `DELETE /{labelId}` | Remove one label. |

## Not verified in this pass

- The exact response shape of the add and remove calls, and the scope list an API key needs for the
  per-conversation routes.

## Automatic labels

Checked against `InsightAutoLabelsController` on 2026-12-09. Needs `manage_inbox_settings` (the same-named scope on an API key). The rules say which label the insights sweep adds for each insight category.

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/insights/auto-labels` | none | `{ available, plan, requiredPlan, categories, rules }` | |
| `PUT /api/v1/insights/auto-labels` | `{ rules: [{ category, labelId }] }` | the same object | `403 plan_upgrade_required` (needs Growth or Enterprise); `404 label_not_found`; `409 auto_labels_changed`; `400 validation_failed` for an unknown category |

`PUT` replaces every rule; an empty `rules` list turns automatic labels off. `categories` is `billing`, `account`, `technical`, `complaint`, `product question`, `other`. Saving is recorded in the audit log.
