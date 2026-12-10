---
title: Management API
description: "Set up a workspace over the API with an API key: which scope opens which route, and where each route is described."
---

# Management API

The Management API is the set of workspace setup routes that an [API key](../guides/CLIENT_CREDENTIALS_INTEGRATION.md) can call: assistant settings, knowledge, channels, widgets, integrations, webhooks, inbox settings, teams, reports. They are the same routes the admin app and the [MCP server](../guides/MCP_SERVER.md) use.

Route list generated from the controller attributes on Erghi `main` (cf33777b, 2026-12-09). The shape of each route's request and response is on the page linked in the last column; a route marked "not described here" has no documented shape yet.

## How it works

- **Base URL** `https://api.erghi.ai`. Get a token from `POST /api/v1/auth/token` (see [API keys](../guides/CLIENT_CREDENTIALS_INTEGRATION.md)). API keys are part of the Growth and Enterprise plans.
- **The workspace comes from the token.** No route takes a workspace id.
- **Scopes.** A key reaches only what its scopes allow. The scope column below is the scope that opens the route; `or` means either one works. Some routes need more than the listed scope: webhooks also need `chat:read` on a key, and the reply-engine write routes also need `agent:runtime`.
- **Not available to keys:** billing, team members, API keys, integration credentials, the widget secret and account deletion stay with people. `PUT /api/v1/savings/settings` needs the billing permission, so it is not in the table.
- **Plan limits** apply as in the admin app (for example webhooks need Starter or above) and answer `403` with a `code`.
- **Audit.** Changes made through a key are recorded in the audit log under the key's client ID.
- **Errors** follow the [API reference](../API_REFERENCE.md#errors).

## Scopes

| Scope | Opens |
|---|---|
| `configure_ai` | Assistant settings, knowledge base, help centre, channels, action policies, reply engines |
| `manage_widgets` | Widgets and campaigns |
| `manage_workspace_identity` | Branding |
| `manage_integrations` | Integrations and webhooks |
| `manage_inbox_settings` | Labels, saved replies, teams, routing, business hours, SLA, automations, satisfaction survey |
| `manage_workforce` | Agent status, away reasons, skills, profiles |
| `moderate_social` | Facebook and Instagram comment moderation |
| `view_insights` | Reports, insights, savings figures |
| `view_audit_logs` | Audit log |

## Routes by area

| Route | Scope | Described on |
|---|---|---|
| `GET /api/v1/ai-settings/available-models` | `configure_ai` | [AI settings](./ai-settings.md) |
| `GET /api/v1/ai-settings/cost-usage` | `configure_ai` | [AI settings](./ai-settings.md) |
| `GET /api/v1/ai-settings/voice-usage` | `configure_ai` | [AI settings](./ai-settings.md) |
| `GET /api/v1/ai-settings` | `configure_ai` | [AI settings](./ai-settings.md) |
| `PUT /api/v1/ai-settings` | `configure_ai` | [AI settings](./ai-settings.md) |
| `DELETE /api/v1/admin/action-policies/{id}` | `configure_ai` | [Action policies](./action-policies.md) |
| `GET /api/v1/admin/action-policies/operations/{operationId}/fields` | `configure_ai` | [Action policies](./action-policies.md) |
| `GET /api/v1/admin/action-policies/operations` | `configure_ai` | [Action policies](./action-policies.md) |
| `GET /api/v1/admin/action-policies/stats` | `configure_ai` | [Action policies](./action-policies.md) |
| `GET /api/v1/admin/action-policies/{id}` | `configure_ai` | [Action policies](./action-policies.md) |
| `GET /api/v1/admin/action-policies` | `configure_ai` | [Action policies](./action-policies.md) |
| `PATCH /api/v1/admin/action-policies/{id}/active` | `configure_ai` | [Action policies](./action-policies.md) |
| `POST /api/v1/admin/action-policies/test` | `configure_ai` | [Action policies](./action-policies.md) |
| `POST /api/v1/admin/action-policies` | `configure_ai` | [Action policies](./action-policies.md) |
| `PUT /api/v1/admin/action-policies/{id}` | `configure_ai` | [Action policies](./action-policies.md) |
| `GET /api/v1/admin/audit-logs` | `view_audit_logs` | [Audit log and SSO](./audit-and-sso.md) |
| `DELETE /api/v1/automations/{id}` | `manage_inbox_settings` | [Automations](./automations.md) |
| `GET /api/v1/automations/runs` | `manage_inbox_settings` | [Automations](./automations.md) |
| `GET /api/v1/automations/{id}` | `manage_inbox_settings` | [Automations](./automations.md) |
| `GET /api/v1/automations` | `manage_inbox_settings` | [Automations](./automations.md) |
| `POST /api/v1/automations/reorder` | `manage_inbox_settings` | [Automations](./automations.md) |
| `POST /api/v1/automations/{id}/test` | `manage_inbox_settings` | [Automations](./automations.md) |
| `POST /api/v1/automations` | `manage_inbox_settings` | [Automations](./automations.md) |
| `PUT /api/v1/automations/{id}` | `manage_inbox_settings` | [Automations](./automations.md) |
| `DELETE /api/v1/channels/email` | `configure_ai` | [Channels and social](./channels-social.md) |
| `DELETE /api/v1/channels/meta/connections/{id}` | `configure_ai` | [Channels and social](./channels-social.md) |
| `DELETE /api/v1/channels/slack` | `configure_ai` | [Channels and social](./channels-social.md) |
| `DELETE /api/v1/channels/telegram` | `configure_ai` | [Channels and social](./channels-social.md) |
| `DELETE /api/v1/channels/whatsapp/templates/{id}` | `manage_inbox_settings` | [Channels and social](./channels-social.md) |
| `DELETE /api/v1/channels/whatsapp` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/email` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/meta/connections/{id}/disconnect-preview` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/meta/connections/{id}/settings` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/meta/connections` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/meta/login-config` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/slack` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/telegram` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/whatsapp/signup-config` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/whatsapp/templates` | `manage_inbox_settings` | [Channels and social](./channels-social.md) |
| `GET /api/v1/channels/whatsapp` | `configure_ai` | [Channels and social](./channels-social.md) |
| `GET /api/v1/social/comments` | `moderate_social` | [Channels and social](./channels-social.md) |
| `GET /api/v1/social/connections` | `moderate_social` | [Channels and social](./channels-social.md) |
| `GET /api/v1/social/posts` | `moderate_social` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/email/connect` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/meta/connect/exchange` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/meta/connect` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/slack/connect` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/telegram/connect` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/whatsapp/connect` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/whatsapp/embedded-signup` | `configure_ai` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/whatsapp/templates/sync` | `manage_inbox_settings` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/whatsapp/templates/{id}/submit` | `manage_inbox_settings` | [Channels and social](./channels-social.md) |
| `POST /api/v1/channels/whatsapp/templates` | `manage_inbox_settings` | [Channels and social](./channels-social.md) |
| `POST /api/v1/social/comments/{id}/done` | `moderate_social` | [Channels and social](./channels-social.md) |
| `POST /api/v1/social/comments/{id}/hide` | `moderate_social` | [Channels and social](./channels-social.md) |
| `POST /api/v1/social/comments/{id}/ignore-contact` | `moderate_social` | [Channels and social](./channels-social.md) |
| `POST /api/v1/social/comments/{id}/private-reply` | `moderate_social` | [Channels and social](./channels-social.md) |
| `POST /api/v1/social/comments/{id}/reply` | `moderate_social` | [Channels and social](./channels-social.md) |
| `POST /api/v1/social/comments/{id}/unhide` | `moderate_social` | [Channels and social](./channels-social.md) |
| `PUT /api/v1/channels/meta/connections/{id}/settings` | `configure_ai` | [Channels and social](./channels-social.md) |
| `PUT /api/v1/channels/whatsapp/templates/{id}` | `manage_inbox_settings` | [Channels and social](./channels-social.md) |
| `DELETE /api/v1/conversation-labels/{id}` | `manage_inbox_settings` | [Conversation labels](./conversation-labels.md) |
| `GET /api/v1/conversation-labels` | `manage_inbox_settings` | [Conversation labels](./conversation-labels.md) |
| `GET /api/v1/insights/auto-labels` | `manage_inbox_settings` | [Conversation labels](./conversation-labels.md) |
| `POST /api/v1/conversation-labels` | `manage_inbox_settings` | [Conversation labels](./conversation-labels.md) |
| `PUT /api/v1/conversation-labels/{id}` | `manage_inbox_settings` | [Conversation labels](./conversation-labels.md) |
| `PUT /api/v1/insights/auto-labels` | `manage_inbox_settings` | [Conversation labels](./conversation-labels.md) |
| `DELETE /api/v1/help-centre/articles/{id}` | `configure_ai` | [Help centre](./help-centre.md) |
| `GET /api/v1/help-centre/articles/{id}` | `configure_ai` | [Help centre](./help-centre.md) |
| `GET /api/v1/help-centre/articles` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles/preview` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles/{id}/publish` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles/{id}/reindex` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles/{id}/sync/accept` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles/{id}/sync/dismiss` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles/{id}/unpublish` | `configure_ai` | [Help centre](./help-centre.md) |
| `POST /api/v1/help-centre/articles` | `configure_ai` | [Help centre](./help-centre.md) |
| `PUT /api/v1/help-centre/articles/{id}` | `configure_ai` | [Help centre](./help-centre.md) |
| `GET /api/v1/insights/conversations` | `view_insights` | [Insights guide](../guides/CONVERSATION_INSIGHTS.md) |
| `GET /api/v1/insights/export.csv` | `view_insights` | [Insights guide](../guides/CONVERSATION_INSIGHTS.md) |
| `GET /api/v1/insights/summary` | `view_insights` | [Insights guide](../guides/CONVERSATION_INSIGHTS.md) |
| `DELETE /api/v1/integrations/{id}` | `manage_integrations` | [Integrations](./integrations.md) |
| `GET /api/v1/integrations/{id}` | `manage_integrations` | [Integrations](./integrations.md) |
| `GET /api/v1/integrations` | `manage_integrations` | [Integrations](./integrations.md) |
| `PATCH /api/v1/integrations/{id}/active` | `manage_integrations` | [Integrations](./integrations.md) |
| `PATCH /api/v1/integrations/{id}` | `manage_integrations` | [Integrations](./integrations.md) |
| `POST /api/v1/integrations/upload-spec` | `manage_integrations` | [Integrations](./integrations.md) |
| `POST /api/v1/integrations/{id}/refresh-endpoints` | `manage_integrations` | [Integrations](./integrations.md) |
| `POST /api/v1/integrations/{id}/replace-spec` | `manage_integrations` | [Integrations](./integrations.md) |
| `POST /api/v1/integrations/{id}/test` | `manage_integrations` | [Integrations](./integrations.md) |
| `PUT /api/v1/integrations/{id}/endpoints/{endpointId}/timeout` | `manage_integrations` | [Integrations](./integrations.md) |
| `PUT /api/v1/integrations/{id}/endpoints/{endpointId}/tool-context` | `manage_integrations` | [Integrations](./integrations.md) |
| `PUT /api/v1/integrations/{id}/tool-context` | `manage_integrations` | [Integrations](./integrations.md) |
| `DELETE /api/v1/rag/crawl/schedule/{id}` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `DELETE /api/v1/rag/documents/{documentId}` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `GET /api/v1/rag/crawl/schedules` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `GET /api/v1/rag/crawl/{jobId}` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `GET /api/v1/rag/documents` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `GET /api/v1/rag/search` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/crawl/schedule` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/crawl/{jobId}/cancel` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/crawl` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/documents/ingest` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/documents/upload` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/documents/{documentId}/retry-embedding` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/playground` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `POST /api/v1/rag/qa` | `configure_ai` | [Knowledge base](./knowledge-base.md) |
| `DELETE /api/v1/canned-responses/{id}` | `manage_inbox_settings` | [Macros and saved replies](./macros-and-saved-replies.md) |
| `GET /api/v1/canned-responses` | `manage_inbox_settings` | [Macros and saved replies](./macros-and-saved-replies.md) |
| `POST /api/v1/canned-responses` | `manage_inbox_settings` | [Macros and saved replies](./macros-and-saved-replies.md) |
| `PUT /api/v1/canned-responses/{id}` | `manage_inbox_settings` | [Macros and saved replies](./macros-and-saved-replies.md) |
| `GET /api/v1/reply-engines` | `configure_ai or manage_widgets` | Reply engines (Enterprise): shape not described here |
| `GET /api/v1/csat/responses` | `view_insights` | [Reports](./reports.md) |
| `GET /api/v1/csat/settings` | `manage_inbox_settings` | [Reports](./reports.md) |
| `GET /api/v1/reports/breakdown` | `view_insights` | [Reports](./reports.md) |
| `GET /api/v1/reports/export.csv` | `view_insights` | [Reports](./reports.md) |
| `GET /api/v1/reports/first-response-distribution` | `view_insights` | [Reports](./reports.md) |
| `GET /api/v1/reports/social/export.csv` | `view_insights` | [Reports](./reports.md) |
| `GET /api/v1/reports/social` | `view_insights` | [Reports](./reports.md) |
| `GET /api/v1/reports/summary` | `view_insights` | [Reports](./reports.md) |
| `PUT /api/v1/csat/settings` | `manage_inbox_settings` | [Reports](./reports.md) |
| `GET /api/v1/savings/settings` | `view_insights` | [Savings](./savings.md) |
| `GET /api/v1/savings/summary` | `view_insights` | [Savings](./savings.md) |
| `DELETE /api/v1/inboxes/{type}/{id}/business-hours` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `DELETE /api/v1/inboxes/{type}/{id}/members/{userId}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `DELETE /api/v1/sla-policies/{id}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `DELETE /api/v1/teams/{id}/members/{userId}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `DELETE /api/v1/teams/{id}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/assignment-settings` | `manage_inbox_settings or manage_workforce` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/business-hours` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/inbox-settings/members` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/inboxes/{type}/{id}/business-hours` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/inboxes/{type}/{id}/members` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/sla-policies/{id}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/sla-policies` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/teams/{id}/members` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/teams/{id}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `GET /api/v1/teams` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `POST /api/v1/inboxes/{type}/{id}/members` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `POST /api/v1/sla-policies` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `POST /api/v1/teams/{id}/members` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `POST /api/v1/teams` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `PUT /api/v1/assignment-settings` | `manage_inbox_settings or manage_workforce` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `PUT /api/v1/business-hours` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `PUT /api/v1/inboxes/{type}/{id}/business-hours` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `PUT /api/v1/sla-policies/{id}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `PUT /api/v1/teams/{id}` | `manage_inbox_settings` | [Teams, routing, SLA](./teams-routing-sla.md) |
| `DELETE /api/v1/webhooks/{id}` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `GET /api/v1/webhooks/deliveries/{deliveryId}` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `GET /api/v1/webhooks/event-types` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `GET /api/v1/webhooks/{id}/deliveries` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `GET /api/v1/webhooks/{id}` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `GET /api/v1/webhooks` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `POST /api/v1/webhooks/deliveries/{deliveryId}/retry` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `POST /api/v1/webhooks/{id}/rotate-secret` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `POST /api/v1/webhooks/{id}/test` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `POST /api/v1/webhooks` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `PUT /api/v1/webhooks/{id}` | `manage_integrations` | [Webhooks](./webhooks.md) |
| `DELETE /api/v1/campaigns/{id}` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `DELETE /api/widgets/{id}` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `GET /api/v1/branding` | `ConfigureAiPolicyScope or ManageWorkspaceIdentityScope` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `GET /api/v1/campaigns/{id}` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `GET /api/v1/campaigns` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `GET /api/v1/widgets/{widgetId}/reply-engine` | `configure_ai or manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `GET /api/widgets/{id}` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `GET /api/widgets` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `POST /api/admin/widgets` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `POST /api/v1/branding/custom-domain` | `manage_workspace_identity` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `POST /api/v1/branding/verify-domain` | `manage_workspace_identity` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `POST /api/v1/campaigns` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `POST /api/widgets` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `PUT /api/v1/branding` | `ConfigureAiPolicyScope or ManageWorkspaceIdentityScope` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `PUT /api/v1/campaigns/{id}` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `PUT /api/v1/widgets/{widgetId}/reply-engine` | `configure_ai` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `PUT /api/widgets/{id}` | `manage_widgets` | [Widgets, campaigns, branding](./widgets-campaigns-branding.md) |
| `DELETE /api/v1/workforce/away-reasons/{id}` | `manage_workforce` | [Workforce](./workforce.md) |
| `DELETE /api/v1/workforce/skills/{id}` | `manage_workforce` | [Workforce](./workforce.md) |
| `GET /api/v1/reports/agent-performance/export.csv` | `view_insights` | [Workforce](./workforce.md) |
| `GET /api/v1/reports/agent-performance` | `view_insights` | [Workforce](./workforce.md) |
| `GET /api/v1/reports/agent-status/export.csv` | `view_insights` | [Workforce](./workforce.md) |
| `GET /api/v1/reports/agent-status/timeline` | `view_insights` | [Workforce](./workforce.md) |
| `GET /api/v1/reports/agent-status` | `view_insights` | [Workforce](./workforce.md) |
| `GET /api/v1/workforce/agents/{userId}/profile` | `manage_workforce` | [Workforce](./workforce.md) |
| `GET /api/v1/workforce/away-reasons` | `manage_workforce` | [Workforce](./workforce.md) |
| `GET /api/v1/workforce/live` | `manage_workforce` | [Workforce](./workforce.md) |
| `GET /api/v1/workforce/settings` | `manage_workforce` | [Workforce](./workforce.md) |
| `GET /api/v1/workforce/skills` | `manage_workforce` | [Workforce](./workforce.md) |
| `POST /api/v1/workforce/agents/{userId}/sign-out` | `manage_workforce` | [Workforce](./workforce.md) |
| `POST /api/v1/workforce/away-reasons` | `manage_workforce` | [Workforce](./workforce.md) |
| `POST /api/v1/workforce/skills` | `manage_workforce` | [Workforce](./workforce.md) |
| `PUT /api/v1/workforce/agents/{userId}/profile` | `manage_workforce` | [Workforce](./workforce.md) |
| `PUT /api/v1/workforce/agents/{userId}/status` | `manage_workforce` | [Workforce](./workforce.md) |
| `PUT /api/v1/workforce/away-reasons/{id}` | `manage_workforce` | [Workforce](./workforce.md) |
| `PUT /api/v1/workforce/settings` | `manage_workforce` | [Workforce](./workforce.md) |
| `PUT /api/v1/workforce/skills/{id}` | `manage_workforce` | [Workforce](./workforce.md) |
