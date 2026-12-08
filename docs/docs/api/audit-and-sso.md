---
title: Audit log and SSO API
description: Read the workspace audit log, and manage SAML single sign-on settings.
---

# Audit log and SSO API

Checked against `SecurityAuditController`, `SsoController`, `SsoSignInController` and
`WorkspaceSsoService` on 2026-12-08.

## Audit log

`GET /api/v1/admin/audit-logs` needs `view_audit_logs` (an API key needs that scope).

| Query | Meaning |
|---|---|
| `category` | Optional filter. The categories in code are `billing`, `integrations`, `settings`, `security`, `users`, `rag`, `agent` and `social`. |
| `limit` | Default 50, clamped to 1-200. |
| `offset` | Default 0, never below 0. |

The response is `{ "items": [...], "total": n, "limit": n, "offset": n }`, and `limit` and
`offset` echo the values actually used after clamping. This is the `limit`/`offset` style, not the
`page` style used elsewhere (see [pagination](../API_REFERENCE.md)).

Each item has `id`, `category`, `action`, `summary`, `actorUserId`, `actorEmail`, `entityType`,
`entityId`, `metadataJson` (a JSON string, or null) and `createdAt`. `action` is a string made of
the category and an event name, for example `billing.plan_changed`, `integration.webhook_created`,
`settings.team_member_added`, `rag.document_ingested`, `security.policy_updated`,
`users.role_created`, `agent.api_key_issued` or `social.comment_hidden`. The names are constants in
`SecurityAuditActions` and the list grows with the product, so match on the prefix rather than
expecting a closed set. A few events use other action strings (for example
`workforce.signed_out`, `reply_engine.bound`, `contact.erased`).

## Single sign-on (SAML)

Enterprise plan. Every route needs `manage_users`, which API keys cannot hold, so these routes are
for signed-in people only.

| Route | Notes |
|---|---|
| `GET /api/v1/sso` | Current settings. Open to anyone who manages users, so the page can explain what the plan offers. |
| `PUT /api/v1/sso` | Body `{ metadataUrl, metadataXml, domains, defaultRole, requireSso }`. Give either the metadata URL or the XML. `defaultRole` is the name of a role in the workspace (blank means `Agent`); `Owner` and unknown names are refused. At most 10 domains. |
| `POST /api/v1/sso/domains/{domain}/verify` | Domain ownership is proved with a DNS TXT record: the value `erghi-sso-verification=<token>` at `_erghi-sso.<domain>`. The call returns the settings, or 422 `sso_domain_not_verified` if the record is not visible yet. |
| `DELETE /api/v1/sso` | Remove SSO. 204. |
| `POST /api/v1/auth/sso/complete` | Called by the admin portal after the identity provider returns, with the new session. Returns `{ "workspaceId": "<guid>" }`. Any signed-in session may call it; it is not part of integrating SSO. |

Errors are `{"error", "message", "code"}`. Status per code, from `WorkspaceSsoService`:

| Status | Codes |
|---|---|
| 400 | `sso_invalid_metadata` (neither or both of URL and XML, or not SAML metadata), `sso_invalid_domain`, `sso_invalid_role` |
| 402 | `sso_plan_required` |
| 403 | `sso_not_sso_session`, `sso_member_suspended`, `sso_owner_uses_password`; `sso_not_configured` and `sso_domain_not_verified` when returned from `POST /api/v1/auth/sso/complete`; `sso_required` (any request from a password session into a workspace that requires SSO) |
| 404 | `sso_not_configured`, `sso_domain_not_found` (the verify route) |
| 409 | `sso_domain_taken`, `seat_limit_reached` |
| 422 | `sso_domain_not_verified` (the verify route), `sso_idp_changed`, and `sso_invalid_metadata` when the identity provider rejects the metadata |
| 502 | `sso_idp_error` |
| 503 | `sso_unavailable` (SSO is not enabled on the server) |

There is no end-user SSO setup guide in these docs yet.

## Not verified in this pass

- Whether every audit action name in `SecurityAuditActions` is emitted by a live code path.
