---
sidebar_position: 4
title: Set up a channel
description: Step-by-step setup for WhatsApp, Telegram, email, Slack alerts, Facebook and Instagram, with what is available today.
---

# Set up a channel

All channel setup is under **Deploy → Channels**. For what each channel does once it is connected,
see [Channels](./channels.md). Every setup below was checked against the app as of 2026-12-08.

| Channel | What you need | Available today |
|---|---|---|
| WhatsApp, with your own Cloud API details | A permanent access token and phone number ID from Meta | Yes |
| WhatsApp, **Connect with Facebook** | A Facebook login that manages your business | Opens to all businesses once Meta approves our app (review submitted 2026-12-01). The button only appears once it is on. |
| Telegram | A bot token from @BotFather | Yes |
| Email | A mailbox you can forward | Yes, when your Erghi server has email turned on |
| Slack alerts | A Slack Incoming Webhook URL | Yes |
| Facebook and Instagram | Page admin access and an Instagram professional account | Opens to all businesses once Meta approves our app |

## WhatsApp

New to WhatsApp Business? Start with the [WhatsApp guide for beginners](./whatsapp-beginner.md).

### With your own Cloud API details

1. In your Meta Business dashboard, set up the WhatsApp Cloud API and create a **permanent**
   access token.
2. Copy your **phone number ID** (not the phone number itself).
3. In Erghi go to **Deploy → Channels → WhatsApp**, open **Connect manually with an access token**,
   and fill in the access token and phone number ID.
4. Optional: add the **WhatsApp Business Account ID**. It is needed to submit and sync message
   templates from Erghi.
5. Press **Connect**. The card then shows the connected number.

### With Facebook

Press **Connect with Facebook**, log in, choose your business portfolio, choose or create a
WhatsApp Business Account and phone number, and verify the number with the code Meta sends. Keep the
Erghi page open while the Facebook window is up. If Meta does not finish registering the number,
Erghi says so on the final screen. If the button is not on your Channels page, use the manual
steps above.

## Telegram

1. In Telegram, message **@BotFather** and create a bot. Copy the bot token.
2. In Erghi open **Deploy → Channels → Telegram**, paste the token under **Bot token** and press **Connect**.
3. The card then shows the bot's name. Message the bot yourself and check that the message reaches
   your inbox.

## Email

1. Open **Deploy → Channels** and, on the Email card, press **Create forwarding address**.
2. Copy the address that appears.
3. In your mail provider, forward your support mailbox to that address.
4. The card says **Waiting for the first forwarded email** until one arrives, then **Receiving mail since** a date.

Replies are sent from your workspace's email sender settings, with the forwarding address as Reply-To.
If the card says email is not enabled on this server, email is not available yet for you.

## Slack alerts

Slack is for alerts, not replies.

1. In Slack, create an **Incoming Webhook** for the channel you want notified.
2. In Erghi open **Deploy → Channels → Slack Notifications**, paste the webhook URL and press **Connect**.
3. New conversations and escalations post to that channel. Each teammate can also turn on a
   personal ping for conversations assigned to them on their **Account** page.

## Facebook and Instagram

You need admin access to the Facebook Page, an Instagram professional account, and Instagram's
message control set to allow connected tools. Until Meta approves our app for all businesses, the
connect option may be shown as unavailable. How comments are handled is in
[Social inbox](./social-inbox.md).

## Known limits to be aware of

Messaging channels are being improved. Today, do not rely on these:

- WhatsApp messages other than plain text (images, audio, locations, reactions) may not reach your inbox.
- A WhatsApp connection made with your own token can send messages, but replies from customers may not arrive.
- A message that fails to send is not always shown as failed in the conversation.
- Telegram photos and captions may not arrive, and group chats are accepted.

These statements are under review and will be updated when the fixes ship.
