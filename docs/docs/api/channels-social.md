---
title: Channels and social API
description: Routes to connect WhatsApp, Telegram, email, Slack and Meta accounts, and to moderate Facebook and Instagram comments.
---

# Channels and social API

Checked against `WhatsAppChannelConnectionsController`, `ChannelConnectionsController` (Telegram),
`EmailChannelController`, `SlackChannelController`, `MetaConnect*Controller` and
`SocialModerationController` on 2026-12-08. Connection routes need `configure_ai` (an API key
needs that scope). Errors are `{"error": "<text>"}` and often a `code`. Which channels are open to
customers today is on the [intro page](../intro.md); this page only lists routes.

Treat bot tokens and access tokens as secrets and keep them out of logs.

## Connection routes

| Channel | Routes |
|---|---|
| WhatsApp | `GET /api/v1/channels/whatsapp` (status), `POST .../connect` (body `accessToken`, `phoneNumberId`, optional `wabaId`), `POST .../embedded-signup` (body `code`, `wabaId`, `phoneNumberId`), `GET .../signup-config`, `DELETE /api/v1/channels/whatsapp`. |
| Telegram | `GET /api/v1/channels/telegram`, `POST .../connect` (body `botToken`), `DELETE /api/v1/channels/telegram`. |
| Email | `GET /api/v1/channels/email`, `POST .../connect` (no body), `DELETE /api/v1/channels/email`. |
| Slack | `GET /api/v1/channels/slack`, `POST .../connect` (body `webhookUrl`), `DELETE /api/v1/channels/slack`. |
| Facebook and Instagram | `GET /api/v1/channels/meta/login-config`, `POST .../connect/exchange` (body `code`, `redirectUri`), `POST .../connect` (body `sessionId`, `assets`), `GET .../connections`, `DELETE .../connections/{id}`. |

Status `GET`s return `{ "connected": false }` when nothing is connected, and otherwise
`connected` plus channel details (Telegram: `botUsername`; WhatsApp: `phoneNumberId`; Slack:
`connectedAt`).

Errors you can rely on:

- WhatsApp connect: `400` when `accessToken` or `phoneNumberId` is missing, or Meta rejects them; `502` when the WhatsApp Cloud API cannot be reached; `409` if the number was just connected to another workspace. Embedded signup returns `400` with codes `whatsapp_code_required`, `whatsapp_signup_not_configured`, `whatsapp_waba_not_granted`, `whatsapp_phone_not_found` and `whatsapp_waba_mismatch`, and `409 whatsapp_connect_race`.
- Telegram: `400` for a missing or rejected token, `502` if Telegram is unreachable.
- Slack: `400` unless `webhookUrl` is an `https://hooks.slack.com/...` Incoming Webhook URL that Slack accepts a test message on.
- Email: `503 email_channel_unavailable` when the email channel is not configured on the server. Connecting twice returns the existing status.

Per-account Meta settings: `GET`/`PUT /api/v1/channels/meta/connections/{id}/settings` (booleans such as
`autoHideSpam`, `autoHideScamImpersonation`, `autoHideAbuse`, `autoPublicRepliesEnabled`, plus
`commentReplyMode`, `maxAutoPublicRepliesPerPostPerHour` and `allowedLinkDomains`; turning on a
capability the account has not granted returns `400` and needs a reconnect), and
`GET .../connections/{id}/disconnect-preview`.

## Social moderation

Reads need `view_conversations` (people) or an API key with `moderate_social`; every action needs
`moderate_social`.

| Route | Notes |
|---|---|
| `GET /api/v1/social/connections` | Connected accounts. |
| `GET /api/v1/social/posts` | Query `connectionId`, `page` (1-10000), `pageSize` (1-100, default 25). Returns a page with the items, `total`, `page` and `pageSize`. |
| `GET /api/v1/social/comments` | Query `connectionId`, `postId`, `category`, `hidden`, `needsAttention`, `unanswered`, `page`, `pageSize`. Same page shape. Bad category: `400 invalid_category`. |
| `POST /api/v1/social/comments/{id}/hide`, `.../unhide` | |
| `POST /api/v1/social/comments/{id}/reply` | Body `{ "text": "..." }`, a public reply. |
| `POST /api/v1/social/comments/{id}/private-reply` | Body `{ "text": "..." }`. |
| `POST /api/v1/social/comments/{id}/done` | Mark handled. |
| `POST /api/v1/social/comments/{id}/ignore-contact` | Returns `{ contactId, ignored: true }`. |

Conflicts (`409`): `needs_reauth` (reconnect the account), `connection_unavailable`,
`comment_deleted`, `cannot_reply`, `private_reply_expired`, `private_reply_used`,
`cannot_ignore_own_account`. `502 meta_error` when Meta does not accept the call.
Reports for these are on the [Reports API](./reports.md#social-reports).

## Not covered or not verified

- WhatsApp message templates and the 24-hour reply window routes, the provider webhook receivers (signature-checked, not for customers to call), and Meta data-deletion callbacks.
- The shape of each status response beyond the fields named here.
- Whether Facebook, Instagram and comments are open to every customer: Meta's December 2026 approval covers WhatsApp only, so Facebook and Instagram still need their own review.
