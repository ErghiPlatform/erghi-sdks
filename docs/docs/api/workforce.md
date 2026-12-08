---
title: Workforce API
description: Routes for agent presence, away reasons, routing skills, workforce settings and the live view.
---

# Workforce API

Checked against `WorkforceController` on 2026-12-08. Base path `/api/v1/workforce`. Errors are
`{"error": "<text>", "code": "<code>"}`. Routes that act on yourself (`me/...`, `offers/...`) need
`view_conversations`, which API keys cannot hold. Routes marked **manage** need `manage_workforce`
(an API key can hold that scope).

## Presence

| Route | Access | Notes |
|---|---|---|
| `GET /me/status`, `PUT /me/status` | `view_conversations` | Your own presence. Body `{ state, reasonId?, note?, returnChats? }`. `state` is `ready`, `away` or `offline` (`online` is accepted as `ready`); anything else is a `400`. `note` is limited by the validator; `returnChats: true` with `away` returns the agent's assigned chats to the queue now. |
| `PUT /agents/{userId}/status` | manage | Set another agent's state. Unknown agent: `404 not_found`. |
| `POST /agents/{userId}/sign-out` | manage | Sign an agent out of presence. |
| `GET /agents/{userId}/profile`, `PUT /agents/{userId}/profile` | manage | Includes `maxConcurrentChats`. |
| `GET /live` | `view_conversations` or manage | The live view of agents and their state. A plan without workforce analytics sees only the personal view, not an error. |
| `GET /offers/mine`, `POST /offers/{offerId}/accept`, `POST /offers/{offerId}/decline` | `view_conversations` | Conversation offers made to you. Accept returns `{ "conversationId": "..." }`. |

## Away reasons

`GET /away-reasons` (`view_conversations` or manage; `includeArchived` query),
`POST /away-reasons`, `PUT /away-reasons/{id}`, `DELETE /away-reasons/{id}` (query
`deleteIfUnused`) (manage). Body `{ name, color, maxMinutes, reassignChats, sortOrder }`; the name
is required (`400 validation_failed`) and unique (`409 reason_name_taken`), the colour defaults to
`#64748b`, at most 30 active reasons (`409 reason_limit`), and the default Away reason cannot be
archived (`409 reason_protected`).

## Routing skills

`GET /skills` (`view_conversations` or manage; `includeArchived`), `POST /skills`,
`PUT /skills/{id}`, `DELETE /skills/{id}` (`deleteIfUnused`) (manage). Body: a name and a
description, both required (`400 validation_failed`). Names are unique (`409 skill_name_taken`),
at most 30 active skills (`409 skill_limit`).

## Settings

`GET /settings` (`view_conversations` or manage) and `PUT /settings` (manage), with
`statusOnSignIn` among the fields. Turning on AI routing on a plan without it returns
`403 plan_required`.

## Reports

The workforce reports (`agent-status`, `agent-performance`) are under
`/api/v1/reports`; see [Reports API](./reports.md#workforce-reports).

## Response shapes (verified)

A status response (`/me/status`, `/agents/{userId}/status`, `sign-out`) is `{ state, reasonId, reasonName, reasonColour, since, seq, source, changedByName, note, activeChats, capacity, awayReassignMinutes }`. `note` is always null for an API key. An away reason in a response is `{ id, name, colour, maxMinutes, reassignChats, isSystem, systemKey, sortOrder, archived }`: the request field is `color`, the response field is `colour`. Request limits: reason name up to 40 characters, `color` a hex value such as `#2563eb`, `maxMinutes` 1 to 1,440.

Agent profile `PUT` body: `{ maxConcurrentChats?, languages?, skills? }`; `maxConcurrentChats` 0 means never auto-assign, `skills` is `[{ skillId, level }]` with `level` 1 (basic), 2 (skilled) or 3 (expert) and replaces the agent's skills when present. `PUT /settings` is a partial update: `statusOnSignIn` (`ready` or `away`), `requireAwayReason`, `idleAwayMinutes`, `signOutAfterHoursMinutes`, `autoAwayAfterMissedOffers` (0 turns a numeric one off) and `routing: { aiRoutingEnabled, languageMatch (off, preferred, required), skillWaitSeconds, offerMode (off, ring), offerTimeoutSeconds }`. Two saves at once: `409 concurrent_update`.

## Not verified in this pass

- The fields of the live view and the `GET` settings and profile responses.
- How skills and away reasons feed routing decisions.
