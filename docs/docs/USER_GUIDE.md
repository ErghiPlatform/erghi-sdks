---
sidebar_position: 2
title: Quick start
description: Sign up, add your knowledge, put the chat widget on your site and get your first conversation.
---

# Quick start

This page takes you from sign-up to a live assistant on your website. It takes about fifteen
minutes if your website already answers most customer questions.

## 1. Create your workspace

Go to [app.erghi.ai/register](https://app.erghi.ai/register). Every sign-up button on
[erghi.ai](https://erghi.ai) leads there. You enter:

- your workspace name (usually your company name),
- your name, work email and a password,
- optionally a phone or WhatsApp number, an Instagram account and your website, so we can reach
  you if you need help.

No card is needed. Every new workspace starts on the **Free** plan.

Confirm your email address with the link we send you, then sign in.

### Set up two-factor sign-in

Workspace Owners sign in with a second factor. The first time you sign in as an Owner, Erghi shows
a set-up screen before anything else:

1. Scan the QR code with an authenticator app (or type the key it shows into the app).
2. Enter the 6-digit code the app shows.
3. Erghi then shows **Save your recovery codes**. They are shown once. Store them somewhere safe:
   a recovery code plus your password is how you get back in if you lose your phone.

If you have no recovery codes and lose your authenticator, email [support@erghi.ai](mailto:support@erghi.ai).
Accounts that sign in through single sign-on use their identity provider instead. API keys are not
affected; see [API reference](./API_REFERENCE.md#teammate-token-for-your-own-internal-tools) for
what this means for scripts that sign in as a person.

## 2. Choose a plan, or stay on Free

After you sign in for the first time you land on **Billing → Plans**.

- **Stay on Free** and go to the dashboard. You can upgrade at any time.
- **Starter** has a 14-day free trial. Checkout asks for a card; you are charged when the trial ends
  unless you cancel first.
- **Growth** opens checkout straight away.
- **Enterprise** has no self-serve checkout. Use **Contact sales** on the same page.

If you chose a plan on the pricing page before signing up, Erghi remembers it and highlights it here.
See [Billing and plans](./product/billing.md) for what each plan includes.

## 3. Work through the dashboard checklist

The dashboard shows a **Get your assistant live** checklist. It has four steps.

### Create a widget

Go to **Deploy → Widgets → Create Widget**. Give it a name, the domain it runs on (its subdomains
are included) and a welcome message. Leave the welcome message empty and the widget greets each
visitor in their own language. See
[Chat widget](./product/widgets.md) for every setting.

### Add knowledge

Go to **AI & knowledge → Knowledge base** and add what the assistant should know:

- **Crawl your website.** Enter your site's address and Erghi reads its pages.
- **Upload files.** PDF, Word, text, Markdown or CSV files, up to 10 MB each.
- **Add FAQs** for anything your site doesn't say: prices, shipping, refunds, opening hours.

Then open **AI & knowledge → Playground** and ask the questions your customers ask. Playground
messages don't count toward your plan's usage. See [AI assistant and knowledge](./product/ai-assistant.md).

### Invite a teammate

Go to **Settings → Team → Invite Agent**, enter their email and choose a role. They get an invitation
email. See [Team, roles and security](./product/team-and-security.md).

### Get your first conversation

Copy the embed code from **Deploy → Widgets → Get Code** and paste it into your site's
HTML just before `</body>`:

```html
<script src="https://chat.erghi.ai/widget.js" data-widget-id="your-widget-id" data-api-url="https://api.erghi.ai"></script>
```

The chat bubble appears on your site. Send it a message: the conversation shows up in
**Conversations**, and the checklist step turns green.

Using Shopify? A Shopify app is coming soon; until then paste the snippet into your theme.

## 4. Connect your other channels (optional)

Under **Deploy → Channels** you can bring WhatsApp, email, Telegram and Slack notifications into
the same inbox. See [Channels](./product/channels.md).

## What your visitors see

A chat bubble in the corner of your site. They type a question and the assistant answers from
your knowledge, in their language, with the sources it used. When it can't answer, or the visitor
asks for a person, the conversation goes to your team. Visitors don't need an account.

## Prefer to let an AI assistant set it up?

The [Erghi MCP server](./guides/MCP_SERVER.md) connects Claude, Cursor or another MCP client to your
workspace. It can work through this checklist with you: crawl your site, write the assistant's
instructions, create the widget and give you the embed code.

## FAQ

**Can I have more than one widget?**
Yes, up to your plan's limit (1 on Free, 3 on Starter, 10 on Growth, unlimited on Enterprise). Each
widget has its own settings and embed code, for example one per website or brand.

**Which languages does Erghi support?**
The admin app is available in English, Arabic, French, German and Spanish. The widget's own text
is available in those languages and Dutch, with full right-to-left layout for Arabic. The assistant answers in the visitor's language.

**Can visitors send files?**
Yes, if you turn on **Visitors can attach files** in your workspace's chat settings. Files are
virus-scanned, and your team can always send files. The size limit is 5 MB on
Free and 25 MB on paid plans.

**What happens when nobody on my team is online?**
The assistant keeps answering. When a conversation needs a person, the visitor sees your offline
message and the conversation waits in the queue for your team. You can set
[business hours](./product/inbox.md#business-hours) so visitors know when to expect a reply.

**Can I use my own AI agent instead of Erghi's assistant?**
On Enterprise, yes. Contact [sales@erghi.ai](mailto:sales@erghi.ai).

**Is my data encrypted?**
All traffic to Erghi uses TLS. For security or compliance questions, email
[support@erghi.ai](mailto:support@erghi.ai).
