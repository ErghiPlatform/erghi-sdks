---
title: Integrations API
description: Routes for connecting your own APIs (OpenAPI specs) so the assistant can call them as tools.
---

# Integrations API

Checked against `IntegrationsController` on 2026-12-08. An integration is one of your APIs, described by an OpenAPI
spec, that the assistant can call. How to set one up and what the assistant does with it is in
[API integrations](../product/integrations.md). Field names are camelCase.

**Access.** Every route is `/api/v1/integrations...` and needs `manage_integrations` (the same-named scope on an API
key). Storing credentials is for people only. `GET /api/v1/integrations/tools` is internal to Erghi's own services and
is not part of the public API.

| Route | Body | Success | Errors |
|---|---|---|---|
| `GET /api/v1/integrations?includeEndpoints=` | none | array of `{ id, name, baseUrl, isActive, createdAt, endpointCount }`. With `includeEndpoints=true` each item also carries `requestBindings`, `aiInstructions` and `endpoints` (`id`, `operationId`, `method`, `path`, `summary`, `parametersJson`, `hasRequestBody`, `llmToolSchema`, `requestBindings`, `aiInstructions`, `timeoutSeconds`) | |
| `GET /api/v1/integrations/{id}` | none | the integration | `404` |
| `POST /api/v1/integrations/upload-spec` | multipart form: `specFile` (a `.json`, `.yaml` or `.yml` OpenAPI file), `integrationName`, optional `baseUrl` | `{ id, name, baseUrl, endpointCount, endpoints: [{ operationId, method, path, summary, parametersJson, hasRequestBody }] }` | `400 {"error":"specFile is required."}`, `integrationName is required.`, or the parser's message when the spec is not usable |
| `POST /api/v1/integrations/{id}/replace-spec` | multipart form: `specFile` | `{ id, name, endpointCount }` | `400`; `404` |
| `POST /api/v1/integrations/{id}/refresh-endpoints` | none | `{ id, name, endpointCount, endpoints: [{ operationId, method, path, summary }] }` | `400`; `404` |
| `PATCH /api/v1/integrations/{id}` | `{ baseUrl }` | `{ baseUrl }` (trailing slash removed) | `400`; `404`; `403 base_url_human_only` for an API key once a person has stored credentials for the integration, because credentials are sent to the base URL |
| `PATCH /api/v1/integrations/{id}/active` | `{ isActive }` | `{ isActive }`. An inactive integration is not offered to the assistant | `404` |
| `PUT /api/v1/integrations/{id}/tool-context` | `{ requestBindings?, aiInstructions? }` | `200` | |
| `PUT /api/v1/integrations/{id}/endpoints/{endpointId}/tool-context` | `{ requestBindings?, aiInstructions? }` | the updated integration | `404` |
| `PUT /api/v1/integrations/{id}/endpoints/{endpointId}/timeout` | `{ timeoutSeconds }` (a whole number, or `null` for the default) | the updated integration | `400 validation_failed` outside 1 to 60 seconds; `404` |
| `POST /api/v1/integrations/{id}/credentials` | `{ credentialName, credentialType, credentialData }` (`credentialData` is a map of strings). **Not for API keys** (`403`) | `{ credentialId }` | |
| `POST /api/v1/integrations/{id}/test` | `{ operationId, pathParameters?, queryParameters?, headers?, body?, useSavedCredentials }` (`useSavedCredentials` defaults to true) | `{ success, statusCode, responseTimeMs, error, responseBody, requestUrl }`; `success` means a status below 400, and `responseBody` is cut at 8,192 characters | `404` |
| `DELETE /api/v1/integrations/{id}` | none | `204` | `404` |

`requestBindings` fill parameters from the conversation's context and hide them from the model, and `aiInstructions` tell the model how to use the tool. The exact shape of a binding was not verified in this pass.

Every change above is written to the audit log. Credentials are stored encrypted and are never returned.

Not verified in this pass: size and format limits of an uploaded spec, the allowed `credentialType` values, and the
exact behaviour of `PUT .../tool-context` responses.
