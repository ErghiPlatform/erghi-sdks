---
title: Reports API
description: Read report summaries, breakdowns, first-response distribution, CSAT responses and social reports, and export them as CSV.
---

# Reports API

:::note Definitions change with the next release
What each number means is on [Metric definitions](../product/metrics.md), including the two
definitions that change in the next release (resolved by AI, and the dashboard using the same
definitions as Reports). The route list below is what the code on `main` serves on 2026-12-08.
:::

All routes are `GET` under `/api/v1/reports`, need the `view_insights` permission (an API key needs
the `view_insights` scope), and are **not** plan-gated, except the workforce reports (see the end
of this page). Results only count conversations the caller may open, so a teammate with a narrow
visibility scope sees smaller numbers than an owner.

## Query parameters

| Parameter | Meaning |
|---|---|
| `from`, `to` | `yyyy-MM-dd` (a whole day, both ends included) or an ISO 8601 timestamp (exact instant, `to` exclusive). Defaults: `to` is now, `from` is 30 days before `to`. The range cannot exceed 366 days, and `to` must be after `from`. |
| `timeZone` | IANA name such as `Africa/Cairo`. Date-only bounds are read as days in that zone. Default UTC. Unknown name: 400. |
| `responder` | `human`, `ai` or `all` (default). Filters resolution, response and reply events. It does not change the conversations-created count or satisfaction surveys. |
| `groupBy` | `breakdown` only: `agent`, `team`, `channel`, `widget` or `label`. Required there. |

A bad query returns `400 {"error": "<text>", "code": "invalid_report_query"}`.

## Routes

| Route | Returns |
|---|---|
| `GET /api/v1/reports/summary` | One object: `conversationsCreated`, `resolved`, `medianFrtSeconds`, `avgFrtSeconds`, `avgResolutionSeconds`, `avgReplySeconds`, the same four with `Business` in the name (`medianFrtBusinessSeconds`, ...) counting only business hours, `csatAvg`, `csatResponseRate` and `csatCount`. Averages are `null` when there is no data. |
| `GET /api/v1/reports/first-response-distribution` | `{ "buckets": [n, n, ...] }`, eight counts by first-response time, in order: under 1 minute, 1-5 minutes, 5-15, 15-30, 30-60 minutes, 1-4 hours, 4-24 hours, over 24 hours (lower bound inclusive, upper exclusive). The bounds are in `ReportingRollup.BucketUpperBounds`. |
| `GET /api/v1/reports/breakdown?groupBy=...` | An array of rows, busiest first: `id`, `name`, `conversations`, `resolved`, `medianFrtSeconds`, `avgFrtSeconds`, `avgResolutionSeconds`, `avgReplySeconds`, `csatAvg`, `csatCount`. For `agent` and `team`, rows are limited to the agents and teams the caller may see. A conversation can appear under more than one group (for example several labels). |
| `GET /api/v1/reports/export.csv?kind=...` | A CSV file (UTF-8, named `report-<name>-<yyyyMMdd>.csv`, where `<name>` is `summary`, `breakdown-<groupBy>`, `first-response-distribution` or `csat`). `kind` is `summary` (default), `breakdown` (needs `groupBy`), `distribution` or `csat` (also accepts `agentId`, `teamId`, `rating`). Anything else: 400. |

## Satisfaction responses

`GET /api/v1/csat/responses` (`view_insights`) takes `from`, `to`, `timeZone`, `agentId`, `teamId`,
`rating` (1 to 5) and `page` (from 1; the page size is fixed at 25). It returns
`{ "items": [...], "total": n, "ratingDistribution": [n1, n2, n3, n4, n5] }`. Each item has `id`,
`conversationId`, `rating`, `comment`, `agentId`, `agentName`, `teamId`, `channel` (the widget is
`web`), `respondedAt` and `sentAt`. The distribution ignores the `rating` filter. Survey settings
(`GET`/`PUT /api/v1/csat/settings`) need `manage_inbox_settings`: `enabled`, `question`, `channels`
and `expiryHours`. The visitor-facing survey link is anonymous
(`GET`/`POST /api/v1/public/csat/{token}`, rating 1 to 5, an optional comment).

## Social reports

`GET /api/v1/reports/social` (`view_insights`, same `from`/`to`/`timeZone`) returns comments
received and their counts by category, sentiment and channel; automatic and agent hides, hides an
agent undid and the resulting `falsePositiveRate`; comments answered and unanswered with the median
and average response time; AI public replies posted and refused; and DM volume per channel
(inbound and outbound). `GET /api/v1/reports/social/export.csv` is the same data as a CSV file.

## Workforce reports

`/api/v1/reports/agent-status`, `agent-status/timeline`, `agent-status/export.csv`,
`agent-performance` and `agent-performance/export.csv` also need `view_insights`, and return
`403 {"code": "plan_required"}` if the plan's analytics flag is off. On 2026-12-08 the code allows
every plan. Their response shapes are not described here.

:::note Next release: `labels` and `bucketBounds`
In the next release `first-response-distribution` also returns `labels` (the eight bucket names) and
`bucketBounds` (per bucket `label`, `minSeconds` and `maxSeconds`, null for the last). `buckets` is
unchanged. `main` does not return them on 2026-12-08. Source: branch `sweep-reports-fixes`, not merged.
:::

## Not verified in this pass

- The `groupBy` meaning for `agent-status` and `agent-performance` beyond what the workforce page lists.
