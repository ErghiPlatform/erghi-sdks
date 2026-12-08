---
title: WhatsApp templates and the 24-hour window
description: Manage message templates and send one when WhatsApp's 24-hour reply window is closed.
---

# WhatsApp templates and the 24-hour window

Checked against `WhatsAppTemplatesController`, `WhatsAppConversationController`, `WhatsAppReplyGuard`
and `WhatsAppServiceWindow` on 2026-12-08.

## The window

WhatsApp delivers a free-form reply only within 24 hours of the customer's last message
(`WhatsAppServiceWindow.Length`). Outside that, only an approved template can be sent. Erghi checks this
before saving a reply (`WhatsAppReplyGuard`; the conversation workflow endpoint returns `409` with these
codes, and the guard's own documentation lists the portal, agent API, MCP and hub as callers; only the
workflow endpoint was read here):

| Code | Meaning |
|---|---|
| `whatsapp_window_closed` | The customer last wrote more than 24 hours ago, or has not written yet. Send a template. |
| `whatsapp_not_connected` | WhatsApp is not connected for the workspace. |

## Templates

Base path `/api/v1/channels/whatsapp/templates`. Reading needs `view_conversations` or
`manage_inbox_settings`; every change needs `manage_inbox_settings`.

| Route | Notes |
|---|---|
| `GET /api/v1/channels/whatsapp/templates` | The workspace's templates, with their WhatsApp review status. |
| `POST /api/v1/channels/whatsapp/templates` | Body `{ name, language, category, body }`. `category` is `Marketing` or `Utility` (else `400 validation_failed`). Placeholders in the body look like `{{1}}`. |
| `PUT /api/v1/channels/whatsapp/templates/{id}` | Same body. Refused with `409 whatsapp_template_on_meta` once the template is on WhatsApp. |
| `POST /api/v1/channels/whatsapp/templates/{id}/submit` | Send the template to WhatsApp for review. `409 whatsapp_template_on_meta` if it is already there. |
| `POST /api/v1/channels/whatsapp/templates/sync` | Read the templates from your WhatsApp Business account. |
| `DELETE /api/v1/channels/whatsapp/templates/{id}?keepOnMeta=` | Deletes the template, and it on WhatsApp too unless `keepOnMeta=true`. `204`. |

Limits: 250 templates per workspace, a body of at most 1,024 characters (WhatsApp's own limit), a name of
at most 512. Errors: `409 whatsapp_template_limit_reached`, `409 whatsapp_template_name_taken` (same
name and language), `404 whatsapp_template_not_found`, `409 whatsapp_waba_missing` (connect WhatsApp with
Facebook first so Erghi can manage templates), `400` with the code `whatsapp_template_sync_failed` or
`whatsapp_template_delete_failed` plus WhatsApp's message when WhatsApp refuses, and `502 meta_unreachable`.

## Sending a template into a conversation

Base path `/api/v1/conversations/{conversationId}/whatsapp`, needs `view_conversations`.

| Route | Notes |
|---|---|
| `GET` | `{ connected, windowOpen, lastCustomerMessageAt, windowClosesAt }`. |
| `POST /template` | Body `{ templateId, variables: ["..."] }`. Returns the sent message. Needs a member user id in the token, else `403 member_required`. |

Errors: `404 whatsapp_template_not_found`, `409 whatsapp_template_not_approved`,
`400 whatsapp_template_variables_mismatch` (the number of `variables` must match the placeholders),
`409 whatsapp_not_connected`, `409 whatsapp_recipient_missing`, `409 not_whatsapp_conversation`, and
`502 whatsapp_send_failed`.

## Not verified in this pass

- The exact fields of the template list and of the sent-message response.
- The sync rules (which remote templates are added, updated or removed).
