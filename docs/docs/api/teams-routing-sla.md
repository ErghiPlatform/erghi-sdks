---
title: Teams, routing and SLA API
description: Routes for teams, inbox members, assignment mode, business hours and SLA policies.
---

# Teams, routing and SLA API

Checked against `TeamsController`, `InboxRoutingController`, `BusinessHoursController`,
`SlaPoliciesController` and their validators on 2026-12-08. Field names are camelCase. Unless
stated, writes need `manage_inbox_settings` (an API key needs that scope). Limit errors are
`409` with `{"error": "...", "code": "<code>"}`.

## Teams

| Route | Notes |
|---|---|
| `GET /api/v1/teams` | A teammate with `view_conversations` or `manage_inbox_settings`. Each team has a member count. |
| `GET /api/v1/teams/{id}` | Same access. Includes the members. |
| `POST /api/v1/teams` | Body `{ name, description, allowAutoAssign }` (`allowAutoAssign` defaults to true). Name required, at most 100 characters; description at most 500. At most 100 teams per workspace: `409 team_limit_reached`. Returns 201. |
| `PUT /api/v1/teams/{id}` | Same body. |
| `DELETE /api/v1/teams/{id}` | 204. |
| `GET /api/v1/teams/{id}/members` | `{ "userIds": [...] }`. |
| `POST /api/v1/teams/{id}/members` | Body `{ "userId": "<guid>" }`. 204. |
| `DELETE /api/v1/teams/{id}/members/{userId}` | 204. |

## Inbox members and routing

An inbox is a widget or a channel, addressed as `/api/v1/inboxes/{type}/{id}` with `type` equal to
`widget` or `channel`. Any other `type` returns `400 invalid_inbox_type`.

| Route | Notes |
|---|---|
| `GET /api/v1/inboxes/{type}/{id}/members` | `{ "userIds": [...] }`. |
| `POST /api/v1/inboxes/{type}/{id}/members` | Body `{ "userId": "<guid>" }`. The user must be an active member of the workspace (`400 user_not_member`). At most 500 members per inbox (`409 inbox_member_limit_reached`). 204. |
| `DELETE /api/v1/inboxes/{type}/{id}/members/{userId}` | 204. |
| `GET /api/v1/assignment-settings` | `manage_inbox_settings` or `manage_workforce`. Returns `mode`, `capacityLimitEnabled` and `awayReassignMinutes` among others. |
| `PUT /api/v1/assignment-settings` | Body `{ mode, capacityLimitEnabled (default true), awayReassignMinutes }`. `mode` is `legacy`, `round_robin` or `balanced`. `awayReassignMinutes` is `null` or 1 to 1440. Two saves at once: `409 concurrent_update`. |

## Business hours

`GET`/`PUT /api/v1/business-hours` for the workspace, and `GET`/`PUT`/`DELETE
/api/v1/inboxes/{type}/{id}/business-hours` for one inbox, which then overrides the workspace
schedule. Body of a `PUT`:

```json
{
  "enabled": true,
  "timeZone": "Africa/Cairo",
  "schedule": [ { "dayOfWeek": 0, "intervals": [ ... ] } ],
  "holidays": ["2026-12-25"]
}
```

Rules from the validator: `timeZone` is an IANA id; `dayOfWeek` is 0 (Sunday) to 6 (Saturday) and
appears once; at most 8 intervals per day; intervals are `HH:mm`, start before end, and do not
overlap; holidays are `yyyy-MM-dd`, at most 400; enabled hours need at least one open interval.
Errors are `400` with `code: validation_failed`. The interval property names are not documented
here (see below). `DELETE` on an inbox returns 204 and removes its override.

## SLA policies

| Route | Notes |
|---|---|
| `GET /api/v1/sla-policies`, `GET /api/v1/sla-policies/{id}` | `manage_inbox_settings`. Unknown id: `404 sla_policy_not_found`. |
| `POST /api/v1/sla-policies` | At most 50 per workspace: `409 sla_policy_limit_reached`. |
| `PUT /api/v1/sla-policies/{id}` | Same body. |
| `DELETE /api/v1/sla-policies/{id}` | 204. |

Body:

| Field | Rule |
|---|---|
| `name` | Required, at most 100 characters. |
| `firstResponseMinutes`, `nextResponseMinutes`, `resolutionMinutes` | Each `null` or 1 to 525600 (one year). At least one must be set. |
| `businessHoursOnly` | Default false. |
| `matchPriorities` | Any of `none`, `low`, `medium`, `high`, `urgent`. |
| `matchTeamId` | A team in this workspace, else `404 team_not_found`. |
| `matchInboxType` and `matchInboxId` | Sent together or not at all; `widget` or `channel`. Unknown inbox: `404 inbox_not_found`. |
| `isDefault` | A default policy cannot have match criteria. Two defaults saved at once: `409 concurrent_update`. |
| `active` | Property exists on the request; its default was not read in this pass. |

How the clock runs and what happens on a breach (webhooks `sla.warning` and `sla.breached`) is on
[Metric definitions](../product/metrics.md#sla).

## Not verified in this pass

- The business-hours interval property names and the full `GET` response shapes.
- Which policy wins when several match (the selection order was not read).
- The `active` field's default on SLA policies.
- Conversation-level assignment, labels, macros and saved replies, which have their own routes and are not covered.
