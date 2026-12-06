---
sidebar_position: 3
title: Channels
description: Bring WhatsApp, email, Telegram, Facebook, Instagram and Shopify into one inbox, and get Slack alerts.
---

# Channels

Your website widget is one channel. You can connect others under **Deploy → Channels**. Messages
from every channel land in the same inbox, and the assistant, knowledge base, handoff and
satisfaction ratings work the same way on each one. You can give each connected channel its own
assistant instructions, for example a shorter style for WhatsApp.

## WhatsApp

Connect a WhatsApp Business phone number to answer WhatsApp messages from the inbox.

**Connect with your own Cloud API details.** If you already use the WhatsApp Cloud API, enter a
permanent access token and the phone number ID from your Meta Business dashboard.

**Connect with Facebook.** Log in to Facebook, choose or create your WhatsApp Business Account and
phone number, and Erghi does the rest. No access token needed. This option opens to all businesses
once Meta finishes reviewing our app; until then, use your own Cloud API details.

Things to know:

- **Meta bills your business directly** for WhatsApp conversations, using the payment method in
  your WhatsApp Manager. Erghi doesn't charge for them.
- **The 24-hour window.** WhatsApp only allows free-form replies within 24 hours of the customer's
  last message. After that, your team can send an approved **message template**, managed under
  **Deploy → Channels → WhatsApp → Templates**. If Erghi has your WhatsApp Business Account ID (it
  does when you connect with Facebook), you can add a template, submit it to WhatsApp for review and
  sync templates made in WhatsApp Manager. Otherwise, get templates approved in WhatsApp Manager and
  record each one in Erghi with exactly the same name and language. Agents can send a template once
  Meta approves it.
- Don't install the WhatsApp Business phone app on a number you connect to the Cloud API. It
  takes the number off the API.

## Email

Answer customer emails from the inbox. Erghi gives your workspace its own receiving address:

1. In your mail provider (Gmail, Outlook, Google Workspace, Microsoft 365 and so on), forward your
   support mailbox, such as `support@yourcompany.com`, to that address.
2. Set the sender name and address under **Settings → Workspace → Contact & Legal**.

Replies go back to the customer by email, from your workspace's sender address.

## Telegram

Create a bot with Telegram's @BotFather, then paste its token under **Deploy → Channels →
Telegram**. Messages to the bot arrive in your inbox.

## Facebook and Instagram

Reply to Messenger and Instagram direct messages from your inbox, and moderate comments on your
posts. You need:

- admin access to the Facebook Page,
- an Instagram professional account (business or creator),
- Instagram's message control set to allow connected tools.

For **comments**, choose how Erghi handles them:

| Mode | What happens |
|---|---|
| **Off** | Erghi leaves comments alone. |
| **Suggest** | Erghi drafts a reply and a person approves it before it's posted. |
| **Automatic** | Erghi replies in public on its own when it can answer from your knowledge base. |

You can also set a maximum number of public replies per hour, the sites replies may link to, and
automatic hiding of spam, scams and abuse. **Social comments** in the sidebar shows the comment
queue, and **Reports → Social** shows how it's going.

Connecting Facebook and Instagram opens to all businesses once Meta finishes reviewing our app.

## Slack notifications

Connect Slack to get a team-wide alert in a channel when a new conversation starts or is escalated.
Each teammate can also turn on a personal Slack ping for conversations assigned to them, on their
**Account** page. Slack is for alerts; you reply in Erghi.

## Shopify

**Erghi for Shopify** puts the assistant on your store without code.

- **Install** the app from your Shopify admin. It creates an Erghi workspace for the store. Sign in
  to Erghi with your store's email address; the first time, use **Forgot password** to set a
  password.
- **Turn on the chat** with the Erghi app embed in your theme editor, then **Save**. It changes no
  theme code.
- **Product catalog.** Erghi syncs your products and store policies so the assistant can answer
  questions about them. With **product cards** on, it can show products with prices and an add to
  cart button.
- **Already use Erghi?** Choose **Connect an existing Erghi account** in the app to connect the store
  to a workspace you own. A connected store adds its products and policies to your assistant on
  every channel.
- **Billing.** A workspace created from Shopify is billed through Shopify, on the same plans. You
  manage the plan from the app in your Shopify admin.
- **Privacy.** Shopify can send privacy requests (such as data erasure) about shoppers who chatted
  on your store, and Erghi handles them.

Connected stores are listed under **Deploy → API integrations**. Disconnecting a store removes its products
and policies from your assistant and turns off its chat. Past conversations stay in your inbox.
