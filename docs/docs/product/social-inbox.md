---
sidebar_position: 6
title: Social inbox
description: Reply to Facebook and Instagram messages, and let Erghi classify, hide and answer public comments safely.
---

# Social inbox

The social inbox brings **direct messages** and **public comments** from Facebook Pages and
Instagram professional accounts into Erghi. Messages are conversations like any other channel.
Comments appear under **Comments** in the sidebar (shown to people with the *view conversations* or
*Moderate Social Comments* permission).

Connecting Facebook and Instagram is not open to every business yet: it needs a separate Meta review
of Erghi's app. See
[Set up a channel](./channel-setup.md#facebook-and-instagram).

## What happens to a comment

Erghi classifies each comment (question, complaint, praise, spam, scam or impersonation, abuse, other)
with its sentiment and language. If classification is unavailable, the comment stays visible and
unclassified.

- **Hiding.** Erghi hides a comment (it is hidden on Facebook or Instagram, never deleted) only when
  that category's switch is on for the connection, the classifier is at least 70 percent sure, and
  a second, separate check agrees. It never hides a complaint or a question. A comment a teammate
  unhides is not hidden again. Spam and scam hiding are on by default; abuse is off.
- **Replies.** Choose per connection: **Off**, **Suggest** (a person approves each reply) or
  **Automatic** (Erghi answers questions in public from your knowledge base). Automatic replies are
  at most 350 characters, link only to pages your site has indexed or domains you list, are capped
  per post per hour, and end with a marker (`(AI)` by default) so readers can tell they are automated.
  A reply that breaks a rule is not posted; it is left for a person.
- **Private reply.** Teammates can answer a comment by direct message. Meta allows one private
  message per comment, within 7 days.
- **Direct messages.** The AI answers inside the platform's 24-hour window. After that only a person
  can reply.

Teammates can **Ignore** a contact, which blocks them inside Erghi only. It does not block them on
Meta.

## Reports and webhooks

**Reports → Social** shows comment volume and how moderation is going. Your server can follow along
with the `social.comment.received`, `social.comment.replied`, `social.comment.hidden` and
`social.connection.needs_reauth` [webhook events](./integrations.md#webhooks).
