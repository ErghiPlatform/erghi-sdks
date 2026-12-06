---
sidebar_position: 5
title: Reports and insights
description: Response and resolution times, customer satisfaction surveys, what customers ask about, agent activity and social comments.
---

# Reports and insights

## Reports

**Reports** shows response times, resolution times, volume and customer satisfaction for the date
range you choose (up to 366 days).

- **Responder**: look at conversations answered by your team, by the AI, or both.
- **Business hours**: count only time inside your [business hours](./inbox.md#business-hours).
- **Overview** cards: conversations, resolved, median and average first response, average reply
  time, average resolution time and the satisfaction score.
- **Breakdown** by agent, team, widget, channel or label.
- **Satisfaction (CSAT)** tab: average rating, response rate, the spread of ratings and each response
  with its comment. Filter by rating, agent or team.

Every view can be exported as CSV.

### Agents

The **Agents** tab reports on your team's [statuses](./inbox.md#agent-status) for up to 92 days at a
time:

- **Time in status**: how long each agent or team spent Ready, Away and Offline, grouped by agent,
  team or day, including time over a break limit.
- **Timeline**: one agent's day, showing what changed each status (the agent, a supervisor, being
  idle, business hours ending or missed offers).
- **Performance**: chats handled, utilisation, median first reply, offers received, accepted and
  missed, and median time to accept.

### Social

**Reports → Social report** covers Facebook and Instagram comments: comments received, answered,
moderated and response times. See [Facebook and Instagram](./channels.md#facebook-and-instagram).

## Satisfaction surveys (CSAT)

**Satisfaction surveys** asks customers to rate the support they got once a conversation is
resolved. It is off by default.

- When it's on, the customer gets a short message with a link to a one-question survey: a rating
  from 1 to 5 and an optional comment.
- Write your own question, or leave it empty to use the default question in the customer's language.
- Choose the channels to send it on: chat widget, WhatsApp, Telegram, email, Messenger or Instagram.
- Set how long the link works. Customers can change their answer for 24 hours.

Results appear in **Reports → Satisfaction (CSAT)**, and each response sends a `csat.submitted`
[webhook](./integrations.md#webhooks).

For a quick signal on the assistant itself, turn on **thumbs up and down** under AI replies (see
[Chat widget](./widgets.md#satisfaction-rating)).

## Insights

**Insights** answers three questions about your conversations: what customers ask about, how they
feel, and whether the AI solved it. After a conversation is finished, Erghi records its topic,
category, sentiment and outcome. Insights shows the totals, trends and the conversations behind
them.

Insights is on paid plans; Free workspaces aren't classified. Starter shows outcomes, the
AI-resolved rate and sentiment for 30 days. Growth and Enterprise add topics, categories, languages,
summaries and CSV export, over your plan's history period. With
[automatic labels](./inbox.md#labels-and-saved-replies) on, each finished conversation also gets a
label for its category.

For what's recorded, how, and how to read it through the API, see the
[Conversation Insights guide](../guides/CONVERSATION_INSIGHTS.md).

## Dashboard

The **Dashboard** is the quick view: conversations waiting for a person, active and today; how many
the AI resolved on its own; average first reply; message volume and conversations by status over
the date range you pick; how many AI replies visitors rated helpful or not helpful, with the unhelpful
ones listed for review; recent activity; and, while you're getting
started, the **Get your assistant live** checklist. Teammates without the *view conversations*
permission don't see the conversation numbers.
