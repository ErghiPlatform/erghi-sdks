---
title: Widgets, campaigns and branding API
description: Routes for chat widgets, proactive campaigns and workspace branding.
---

# Widgets, campaigns and branding API

Checked against `WidgetController`, `WidgetCampaignsController`, `BrandingController`, `WidgetConfigurationPatch`
and `CampaignRules` on 2026-12-08. Field names are camelCase. Error bodies follow the [API reference](../API_REFERENCE.md#errors).

## Widgets

Needs the `manage_widgets` permission (the same-named scope on an API key). Reading (`GET`) is open to any workspace
member and to a key with `manage_widgets`.

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/widgets` | none | array of widgets | |
| `GET /api/widgets/{id}` | none | widget | `404` (also for another workspace's widget) |
| `POST /api/widgets` | `{ name, slug, configuration? }` | `201` widget | `400 validation_failed`; `403 plan_widget_limit` (with `limit`) |
| `PUT /api/widgets/{id}` | any of `name`, `isActive`, `configuration` (partial) | widget | `404`; `403 plan_widget_limit` when switching a widget on |
| `DELETE /api/widgets/{id}` | none | `204`. This only **deactivates** the widget; the conversation history is kept | `404` |
| `GET /api/widgets/{id}/public` | none, no sign-in | the embed config the script uses; cached for 60 seconds | `404 {"error":"Widget not found or inactive"}` |

A widget is `{ id, workspaceId, name, slug, isActive, configuration, createdAt, updatedAt }`. `configuration`:

| Field | Meaning |
|---|---|
| `allowedDomains` | Host names that may run the widget (up to 20; subdomains included; no `https://`, paths, spaces or wildcards). An empty list means any site |
| `primaryColor`, `secondaryColor` | Colours (defaults `#3b82f6` and `#8b5cf6`) |
| `welcomeMessage` | First message shown |
| `enableAI` | Whether the assistant answers (default true) |
| `requireEmail`, `preChatFormEnabled`, `preChatNameRequired`, `preChatEmailRequired` | Pre-chat form |
| `inheritWorkspaceBranding` | Use the workspace branding (default true) |
| `translations` | Text overrides by key |

On `PUT`, `configuration` is a patch: fields you leave out keep their current value, so sending only
`allowedDomains` does not reset the colours. Slugs beginning with `shopify-` are reserved.

## Campaigns

A campaign is a proactive message the widget shows on matching pages. Needs `manage_widgets`. Creating a campaign
or switching one on needs a paid plan (`403 plan_campaigns_required` on Free); listing, switching off and
deleting always work. At most 25 campaigns per workspace (`409 campaign_limit`).

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/campaigns` | none | `{ allowed, plan, limit, campaigns: [campaign] }` | |
| `GET /api/v1/campaigns/{id}` | none | campaign | `404 campaign_not_found` |
| `POST /api/v1/campaigns` | campaign fields | `201` campaign | `400 validation_failed`; `400 widget_not_found`; `403 plan_campaigns_required`; `403 member_required`; `409 campaign_limit` |
| `PUT /api/v1/campaigns/{id}` | campaign fields (the whole object) | campaign | as above, plus `404` |
| `DELETE /api/v1/campaigns/{id}` | none | `204`. Conversations it started keep their messages | `404` |

Campaign fields: `name` (1 to 100 characters), `message` (1 to 1,000), `widgetIds` (up to 50; empty or null means
every widget; each must belong to this workspace), `urlMatch` (`any`, `contains`, `equals` or `starts_with`),
`urlValue` (required unless `urlMatch` is `any`, up to 500 characters), `delaySeconds` (0 to 3,600),
`onlyDuringBusinessHours`, `isActive`, `startsAt` and `endsAt` (the end must be after the start). The response adds
`id`, `createdAt`, `updatedAt` and the number of conversations the campaign started.

A key can create a campaign (its creator is recorded as an empty id).

## Branding

| Route | Access | Notes |
|---|---|---|
| `GET /api/v1/branding` | any member; key with `configure_ai` or `manage_workspace_identity` | The AI part (system prompt, hints, escalation keywords, handoff mode and similar) is blanked for a caller without `configure_ai` |
| `PUT /api/v1/branding` | see below | Send only the fields to change; a field you leave out is not touched |
| `GET /api/v1/branding/public/{workspaceId}` | none | Public subset the widget needs; read-only |
| `POST /api/v1/branding/logo` | `manage_workspace_identity` (a key with that scope works too) | Multipart `file`. PNG, JPEG or WebP, at most 1 MB, 64 to 1024 px per side, not animated; SVG is refused. Errors carry a `code` such as `logo_missing` or `logo_too_large` (413) |
| `DELETE /api/v1/branding/logo` | `manage_workspace_identity` (a key with that scope works too) | Removes the logo |

`PUT` fields: `companyName`, `primaryColor`, `secondaryColor`, `primaryLanguage`, `widgetTheme` (`light`, `dark`,
`auto`), `widgetPosition` (`bottom-left`, `bottom-right`), `widgetCornerRadius`, `emailFromName`, `emailFromAddress`,
`termsUrl`, `privacyUrl`, `supportUrl` (links must be https), `logoUrl`, `showAiLabel`, `showAgentName`,
`voiceInputEnabled`, `voiceOutputEnabled`, `attachmentsEnabled`, `messageRatingEnabled`, `chatActionsEnabled`,
`chatActionLinkHosts`, `chatActionAppLinks`, and the AI fields `aiAssistantName` (up to 120), `aiSystemPrompt` (up
to 8,000), `aiTone` and `aiAudience` (up to 120), `visitorContextHints` (a JSON list, up to 20,000),
`escalationKeywords`, `handoffMode` (`ai_only`, `queue` or `auto_assign`) and the handoff messages,
`maxConcurrentChatsPerAgent` (1 to 50).

Setting any AI field needs `configure_ai` (`403 configure_ai_required`); setting any other field needs
`manage_workspace_identity` (`403 manage_workspace_identity_required`). A request that mixes both needs both. Limits
and link rules are enforced by the validator; a rejected value is a `400 validation_failed`
with the field under `errors`.

`POST /api/v1/branding/custom-domain` and `POST /api/v1/branding/verify-domain` exist (`manage_workspace_identity`),
but verification only drives a badge and does not prove ownership of the domain, so nothing should rely on it.
