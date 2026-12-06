---
sidebar_position: 1
title: AI assistant and knowledge
description: Teach the assistant about your business, set its tone and instructions, choose models, and decide when it hands a conversation to your team.
---

# AI assistant and knowledge

The assistant answers your customers from what you give it: your website, files, FAQs and help
articles. It answers in the visitor's language and shows the sources it used. When it doesn't know,
it says so and offers a person instead of guessing.

## Knowledge base

**AI & knowledge → Knowledge base** holds everything the assistant can quote from.

| Source | How it works |
|---|---|
| **Website crawl** | Enter a starting address. Erghi follows links on the same site and reads each page. You can re-crawl on a schedule, so the assistant keeps up with changes. Pages per crawl: 30 on Free, 200 on Starter, 1,000 on Growth, unlimited on Enterprise. |
| **Files** | PDF, DOCX, TXT, Markdown or CSV, up to 10 MB each. |
| **FAQs** | A question and its answer. Use them for anything your site doesn't say clearly: prices, delivery times, refund rules, opening hours. |
| **Help centre articles** | Articles you publish in your [help centre](#help-centre) are used too. |

Each document shows its status. If one failed to process, use **Retry**. You can also add
instructions for a topic, for example *"For refund questions, always mention the 14-day window."*

## Help centre

**AI & knowledge → Help centre** is where you write articles for your customers in Markdown.
Published articles appear on your workspace's public help centre page and the assistant uses them to
answer. Edits stay private until you publish them. You can keep articles in a GitHub repository and
sync them.

## Test it in the playground

**AI & knowledge → Playground** lets you chat with the assistant exactly as a visitor would, using
your current knowledge and settings. Playground messages don't count toward your plan's usage. Ask
the questions your customers really ask, including in each language they use, and fix weak answers
by adding an FAQ.

## Assistant persona and instructions

**Settings → Workspace → AI Assistant** describes your assistant in plain language:

- **Assistant name**, shown to visitors.
- **Audience**: who uses the chat, for example *website visitors* or *existing customers*.
- **Tone**: for example *friendly and concise*.
- **Instructions**: your rules. What to help with, what not to discuss, how to talk about prices,
  when to suggest a person.

Write instructions as you would brief a new support hire. The assistant follows them on every
channel. They are not a secret from visitors: someone determined can get the assistant to repeat
them, so don't put anything private there.

**Settings → Workspace → Identity** sets the company name, your primary language (the language the
assistant starts in), brand colours and logo.

## Handing over to your team

**Settings → Workspace → Routing** controls when a conversation goes to a person and what the
visitor sees while they wait.

- A visitor who asks for a person always gets one.
- **Escalation keywords**: phrases that hand off wherever they appear, such as *talk to a human*. A
  single word hands off only when it is the whole message, so ordinary sentences don't trigger it.
- **Queue, handoff and offline messages**: what the visitor sees while waiting, when an agent joins
  and when nobody is available.
- Under **AI Models**, the **escalation level** sets how quickly the assistant offers a person when
  it is unsure.

You can also turn the AI off for one widget (**Deploy → Widgets → Enable AI on this widget**). Its
conversations then go straight to your team.

## Reply buttons

**Settings → Workspace → AI Assistant → Reply buttons** lets the assistant add up to four tappable
buttons under a reply: suggested questions, links, screens in your app or *talk to a person*.
Visitors can always type instead. Links must be `https` and on hosts you allow. App links (such as
`myapp://wallet`) reach your app through the widget's `onAction` callback; see
[Chat widget](./widgets.md#reply-buttons-in-your-app).

## Voice

Under **Settings → Workspace → AI Assistant → Voice**:

- **Voice input** adds a microphone button. Each voice message, up to one minute, is transcribed and
  sent as text in whatever language the visitor speaks. It uses your plan's voice minutes: 30 a
  month on Free, 300 on Starter, 1,500 on Growth, unlimited on Enterprise. Recordings are not
  stored; only the transcript is kept.
- **Read replies aloud** adds a speaker button that uses the visitor's own device voice. It is free
  and nothing extra leaves the device.

## Models, fallbacks and spend

**Settings → Workspace → AI Models** chooses the model that answers and an ordered list of fallback
models, used if the main one is unavailable. Free and Starter use cost-efficient models, Growth
adds standard models and Enterprise can use every model we offer. **Reasoning effort** (on models
that support it) trades a little speed for following instructions more reliably.

**AI & knowledge → AI usage & settings** shows your AI cost over the last 30 days and what prompt
caching saved. It also sets a monthly **spend cap**, a safety limit on AI cost. You can set it up to
your plan's maximum ($3 on Free, $25 on Starter, $90 on Growth). Only Enterprise can remove it.

## When your monthly replies run out

Each plan includes a number of AI replies a month (100 on Free, 2,000 on Starter, 8,000 on Growth).
When they run out, the assistant stops answering: if handoff is on, conversations go to your team,
otherwise the visitor is told the assistant is unavailable. On Starter and Growth you can buy
**reply packs** (1,000 replies for $15) that are used after the monthly allowance and never expire.
See [Billing and plans](./billing.md).

## Answers from your own systems

The assistant can look things up in your systems, such as an order's status or a customer's
balance, through [API integrations](./integrations.md). Use action policies to require
verification before it changes anything.

## Bring your own AI agent (Enterprise)

On Enterprise you can answer conversations with your own AI agent instead of Erghi's assistant, and
keep Erghi's inbox, channels and handoff. Settings are under **Settings → Workspace → Reply
engines**. Contact [sales@erghi.ai](mailto:sales@erghi.ai) to set it up.
