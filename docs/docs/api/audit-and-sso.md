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
`page` style used elsewhere (see [pagination](../API_REFERENCE.md)). The fields of an item were not
read in this pass.

## Single sign-on (SAML)

Enterprise plan. Every route needs `manage_users`, which API keys cannot hold, so these routes are
for signed-in people only.

| Route | Notes |
|---|---|
| `GET /api/v1/sso` | Current settings. Open to anyone who manages users, so the page can explain what the plan offers. |
| `PUT /api/v1/sso` | Body `{ metadataUrl, metadataXml, domains, defaultRole, requireSso }`. The identity-provider metadata comes from the URL or the XML. |
| `POST /api/v1/sso/domains/{domain}/verify` | Check ownership of a listed email domain. |
| `DELETE /api/v1/sso` | Remove SSO. 204. |
| `POST /api/v1/auth/sso/complete` | Called by the admin portal after the identity provider returns, with the new session. Returns `{ "workspaceId": "<guid>" }`. Any signed-in session may call it; it is not part of integrating SSO. |

Errors are `{"error", "message", "code"}`. Codes defined in the code: `sso_unavailable`,
`sso_plan_required`, `sso_not_configured`, `sso_invalid_metadata`, `sso_invalid_domain`,
`sso_invalid_role`, `sso_domain_taken`, `sso_domain_not_found`, `sso_domain_not_verified`,
`sso_idp_changed`, `sso_idp_error`, `sso_not_sso_session`, `sso_member_suspended`,
`sso_owner_uses_password`, `sso_required` and `seat_limit_reached`. The HTTP status for each was not
checked in this pass.  There is no end-user SSO setup guide in these docs yet.

## Not verified in this pass

- Audit item fields and the full list of action names.
- Status codes of the SSO errors, the `defaultRole` values, and the domain-verification method.
