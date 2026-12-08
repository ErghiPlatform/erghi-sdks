---
sidebar_position: 8
title: Metric definitions
description: Exactly what each number in Reports, the dashboard and Billing counts, and how it is measured.
---

# Metric definitions

:::note Updated with the next release
This page describes how the numbers are defined once the next release is live. Two definitions
change in that release: **resolved by AI** now requires the conversation to be Resolved or Closed,
and the **dashboard uses the same definitions as Reports**. Until then the dashboard's
first-reply average and AI-resolved count can differ from Reports. Everything else here matches
Reports today.
:::

## Dates and time zones

- Report dates are read in **UTC**. A date-only `from` or `to` (such as `2026-12-01`) means that
  whole UTC day, both ends included. If you pass a time zone name (for example `Africa/Cairo`), the
  day is that zone's day instead.
- A date with a time (`2026-12-01T10:00:00Z`) is an exact instant, and `to` is exclusive.
- The default range is the last 30 days; the longest is 366 days.
- Usage in Billing (conversations, AI replies, voice minutes) is counted per **UTC calendar month**.

## Reports

| Metric | Definition |
|---|---|
| **Conversations** | Conversations started in the range that have at least one message. A widget that was opened and closed with nothing sent is not counted. The responder filter does not change this count. |
| **Resolved** | Distinct conversations resolved or closed in the range (in the next release). A conversation resolved more than once in the range counts once. |
| **Resolved without AI** | Resolved minus Resolved by AI, so the two add up to Resolved. It includes conversations the AI never replied to and ones handed off, not only ones a person resolved (API field `resolvedByHuman`). |
| **Handoffs** | Conversations escalated or queued for a person in the range (next release). |
| **Agent and team filters** | Select conversations **currently owned by** (assigned to) that agent or team, not the person who handled them. Reassigning a conversation moves its history to the new owner. |
| **Resolved by AI** | A conversation that is **Resolved or Closed**, has at least one AI reply, no message from a person and no handoff to a team. |
| **First response time** | From the visitor's first message to the first reply. The AI and a person are measured separately. For a person, the clock starts when the conversation was queued for a human if the AI answered first, otherwise at the start. Automatic system messages, campaign messages and the satisfaction request are ignored. Shown as the median (the middle value) and the average. |
| **Reply time** | After the first reply: from the first of the visitor's unanswered messages to the next reply. |
| **Resolution time** | From the start of the conversation (or the moment it was reopened) to when it was resolved. Whether it counts as resolved by a person or by the AI follows the same rule as above. |
| **Business-hours variants** | When the inbox has [business hours](./inbox.md#business-hours), first response, reply and resolution times are also computed counting only time inside those hours. Without a schedule there is no business-hours value. |
| **Satisfaction (CSAT) average** | The average of the ratings visitors gave, from 1 to 5. Surveys are placed in the range by the time they were sent. |
| **Satisfaction response rate** | Surveys answered divided by surveys sent. Blank when none were sent. |

How satisfaction surveys are sent: once per resolution, when a conversation is resolved or closed,
the workspace has surveys on, the channel is allowed, the visitor wrote at least one message and we
can reach them. A reopened conversation can get a new survey after it is resolved again. A visitor
may change their answer for a short time, never after the link expires.

## SLA

An SLA policy sets targets for first response, next response and resolution. The clock starts when
the conversation is queued for a person and applies only to conversations queued after the policy
was created. A target is **met** when a person replies (or the conversation is closed, for
resolution) in time and **breached** when it is not. A warning, a breach and a met result are each
recorded once per conversation. You get an `sla.warning` or `sla.breached`
[webhook](./integrations.md#webhooks) and an in-app notification. There is no SLA summary report
yet; the met and breached results are not aggregated anywhere in Reports.

## Usage and cost

| Metric | Definition |
|---|---|
| **Conversations used** | Conversations started in the current UTC calendar month with at least one message, summed across the workspaces you own. |
| **AI replies used** | AI replies sent in the current UTC calendar month, summed across your workspaces, counted against your plan's allowance. Reply packs are used only after the allowance runs out and do not expire. During a pilot, Billing shows the pilot's cap. |
| **AI cost** | The AI provider cost recorded for your workspace, in US dollars, over a window that defaults to the last 30 days: total cost, tokens, cache hit rates and what caching saved. `GET /api/v1/ai-settings/cost-usage?sinceDays=` (needs `configure_ai`) counts tracked AI replies, one per reply even if it made several model calls, in `replies`; `totalCalls` carries the same number and is kept for existing clients (next release). |

## Dashboard

The dashboard shows the same numbers as Reports over the range you pick, plus live counts:
conversations waiting for a person, active conversations, and today's messages. Today means the
current UTC day.
