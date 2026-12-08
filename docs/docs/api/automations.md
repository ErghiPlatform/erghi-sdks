---
title: Automations API
description: Routes for automation rules, their run log, ordering and test runs.
---

# Automations API

Checked against `AutomationRulesController`, `AutomationRuleRules` and the request validators on
2026-12-08. Base path `/api/v1/automations`. Every route needs `manage_inbox_settings` (an API key
needs that scope). Field names are camelCase.

## Access rules

- **All conversations needed.** Rules act on every conversation, so a caller whose visibility is
  limited gets `403 all_conversations_required`.
- **Plan.** Creating a rule on the Free plan returns `403 plan_automations_required`. The list
  response carries `allowed`, `plan` and `limit`.
- **Creating needs a person.** An API key cannot create a rule: `403 member_required`.
- **Limit.** At most 25 rules per workspace: `409 automation_rule_limit`.

## Routes

| Route | Notes |
|---|---|
| `GET /api/v1/automations` | `{ allowed, plan, limit, rules: [...] }`, in run order. |
| `GET /api/v1/automations/{id}` | One rule, or `404 automation_rule_not_found`. |
| `POST /api/v1/automations` | Create. |
| `PUT /api/v1/automations/{id}` | Replace. |
| `DELETE /api/v1/automations/{id}` | 204. |
| `POST /api/v1/automations/reorder` | Body `{ "ids": [ ... ] }`, every rule once, in the new order. A list that does not match the workspace's rules: `400 automation_reorder_mismatch`. Returns the rules in order. |
| `POST /api/v1/automations/{id}/test` | Body `{ "conversationId": "<guid>" }`. Returns `{ matched, conditions: [bool, ...] }`, one entry per condition. Unknown conversation: `404 conversation_not_found`. |
| `GET /api/v1/automations/runs` | Run log, newest first. Query `ruleId`, `conversationId`, `before` (a timestamp: pass the oldest `createdAt` you already have) and `limit` (clamped to 1-100, default 50). Returns `{ runs: [...], hasMore }`. Each run has `id`, `ruleId`, `ruleName`, `conversationId`, `trigger`, `outcome`, `detail` (up to 500 characters, never message text), `actions` (the rule's actions as they were at the time), `depth` and `createdAt`. `outcome` is `applied`, `dry_run`, `failed` (the conditions held but the actions could not be applied; nothing changed), `skipped_loop` (too deep in a chain of rule actions) or `skipped_limit` (rules had already changed this conversation too often in the last hour). |

## Rule body

| Field | Rule |
|---|---|
| `name` | Required, at most 100 characters. |
| `trigger` | `conversation_created`, `conversation_updated`, `message_created` or `conversation_idle`. |
| `idleMinutes` | Required for `conversation_idle` (5 to 43200); not allowed for the other triggers. |
| `conditions` | `{ "match": "all" \| "any", "conditions": [ { "field", "operator", "value" } ] }`, at most 20, no two identical. |
| `actions` | 1 to 10. At most one `send_canned_reply`. |
| `isActive` | Default true. |
| `dryRun` | Default false. A dry-run rule records what it would have done and changes nothing. |
| `stopProcessing` | Default false. A matching rule with this set is the last one to run for that event. |

Condition fields and what they accept:

| Field | Operators | Value |
|---|---|---|
| `status` | `is`, `is_not` | `open`, `pending`, `assigned`, `snoozed`, `resolved` |
| `priority` | `is`, `is_not` | `none`, `low`, `medium`, `high`, `urgent` |
| `channel` | `is`, `is_not` | a lowercase name such as `web_widget`, `whatsapp`, `telegram`, `email` |
| `widget` | `is`, `is_not` | a widget id |
| `team`, `assignee` | `is`, `is_not`, `is_set`, `is_not_set` | an id (none for `is_set`/`is_not_set`) |
| `label` | `has`, `has_not` | a label id |
| `message_text` | `contains`, `not_contains`, `starts_with` | text; only with `message_created` |
| `message_sender` | `is`, `is_not` | `visitor`, `agent`, `ai`, `system`; only with `message_created` |
| `business_hours` | `is` | `open` or `closed` |
| `contact_email` | `is_set`, `is_not_set` | none |
| `changed` | `includes` | `status`, `priority`, `team`, `assignee`, `labels`; only with `conversation_updated` |

The `changed` condition takes one of `status`, `priority`, `team`, `assignee`, `labels`. Action types in the code: `add_label`,
`remove_label`, `assign`, `unassign`, `set_status`, `set_priority`, `snooze`, `add_note`,
`send_canned_reply`, `set_team`. Ids in conditions and actions must exist in the workspace
(`label_not_found`, `team_not_found`, `widget_not_found`, `canned_response_not_found`,
`assignee_not_member`, all 400). A chain of rules that trigger each other stops three levels deep.

## Action shapes

An action is `{ "type": ..., ...fields }` and carries only the fields its type uses; a stray field is a `400`. The
actions are the same as in macros.

| `type` | Fields |
|---|---|
| `add_label`, `remove_label` | `labelId` |
| `assign` | `userId` (an active member) |
| `unassign` | none |
| `set_status` | `status`: `open`, `pending` or `resolved` |
| `set_priority` | `priority`: `none`, `low`, `medium`, `high` or `urgent` |
| `snooze` | exactly one of `snoozeMinutes` (1 to 525,600) or `untilNextReply: true`. A fixed `snoozeUntil` time is refused in a rule |
| `add_note` | `content`, up to 5,000 characters |
| `send_canned_reply` | `cannedResponseId` |
| `set_team` | `teamId`, or empty to clear the team |
