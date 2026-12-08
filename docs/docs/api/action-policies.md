---
title: Action policies API
description: Routes for the rules that gate which of your API calls the assistant may make.
---

# Action policies API

Checked against `ActionPolicyController`, `ActionPolicyRequestValidators` and the policy DTOs on 2026-12-08. An action
policy protects some of your [integration](./integrations.md) operations: the assistant may call them only after
the required steps are done, the visitor is identified, and the arguments match. Field names are camelCase, except
the argument-rule and step-condition field `equals`.

**Access.** All routes are under `/api/v1/admin/action-policies` and need `configure_ai` (the same-named scope on an
API key). Creating, changing, switching and deleting are written to the audit log, with before and after for changes.

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/admin/action-policies` | none | array of policies | |
| `GET /api/v1/admin/action-policies/{id}` | none | policy | `404` |
| `POST /api/v1/admin/action-policies` | `{ policyKey, name, description?, protectedOperations, requiredSteps?, isActive?, requireVerifiedIdentity?, argumentRules? }` | `201` policy | `400 validation_failed`; `409 {"error":...}` when the key is already used |
| `PUT /api/v1/admin/action-policies/{id}` | as above without `policyKey` and `isActive` | policy | `400`; `404`; `409` |
| `PATCH /api/v1/admin/action-policies/{id}/active` | `{ isActive }` | `{ isActive }` | `404` |
| `DELETE /api/v1/admin/action-policies/{id}` | none | `204` | `404` |
| `GET /api/v1/admin/action-policies/operations` | none | the operations of your active integrations that a policy can protect (`operationId`, `method`, `path`, `summary`, `integrationName`, `integrationId`) | |
| `GET /api/v1/admin/action-policies/operations/{operationId}/fields` | none | field paths (names only, never values) seen in this workspace's recent successful calls of that operation, to help choose paths | `400` when `operationId` is blank or over 200 characters |
| `GET /api/v1/admin/action-policies/stats?days=` | none | `{ days, policies: [...] }` with allowed and refused protected calls per policy; `days` 1 to 90 (default 7) | `400` outside that range |
| `POST /api/v1/admin/action-policies/test` | `{ operationId, arguments?, identityVerified?, identity?, metadata?, completedSteps?: [{ key, target? }] }` | `{ allowed, message, pendingStepKey, policyKeys }`. A dry run against the active policies; it changes and audits nothing | `400` for a missing `operationId` or more than 50 `completedSteps` |

A policy: `{ id, policyKey, name, description, protectedOperations, requiredSteps, isActive, createdAt, updatedAt,
requireVerifiedIdentity, argumentRules }`.

## Rules the validator enforces

- `policyKey`: up to 128 characters, letters, digits and underscores, starting with a letter.
- `name`: required, up to 255 characters. `description`: up to 2,000.
- `protectedOperations`: at least one, at most 50, each at most 255 characters and an operation id that exists in an
  active integration; an unknown id is a `400` naming it, with `errors.protectedOperations`.
- A policy must have at least one required step, or `requireVerifiedIdentity`, or at least one argument rule.
- `requiredSteps`: at most 20, each with a different `key` (lowercase snake_case, up to 64 characters), a
  `blockMessage` (required, up to 500 characters) and at least one entry in `prerequisiteOperationIds` (the calls that
  complete the step). A protected operation cannot be its own step's prerequisite.
  Optional per step: `validForMinutes` (1 to 1,440), `singleUse`, `successWhen` (`{ path, equals }`,
  a dotted field path in the prerequisite's JSON response) and `target` (`{ argument, from }`, where `from` is
  `arguments.<path>` or `response.<path>` of the prerequisite call).
- `argumentRules`: `{ argument, equals }`, where `equals` is a literal or a template such as `{{identity.*}}`,
  `{{metadata.*}}` or `{{conversation.id}}`. A missing argument or an unresolvable template is refused.

Also: `validForMinutes` is 1 to 1,440 (24 hours; also the default), a policy has at most 20 argument rules, and each `stats`
entry is `{ policyKey, allowed, blocked, blockedBySteps }` (`blockedBySteps` maps a step key to how often it blocked).
`operations/{operationId}/fields` returns `{ operationId, arguments, response, sampledCalls }`, empty until the operation
has been called successfully once.
