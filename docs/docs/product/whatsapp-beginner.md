---
sidebar_position: 5
title: WhatsApp for beginners
description: A plain-language guide to answering WhatsApp customers in Erghi, for business owners who are not technical.
---

# WhatsApp for beginners

This guide is for owners who have never used the WhatsApp Business Platform. You do not need to be
technical, but you do need a few accounts first.

## What connecting WhatsApp means

Erghi connects to **WhatsApp Cloud API**, Meta's business service. Customers message your business
number on WhatsApp, and you and your AI assistant answer from the Erghi inbox.

## What you need before you start

- A Facebook account that manages your business (a Meta Business portfolio).
- A phone number you can receive a verification code on.
- A payment method in WhatsApp Manager. **Meta bills your business directly** for WhatsApp
  conversations. Erghi does not charge for them.

## Important: the number

- Do not install the **WhatsApp Business phone app** on a number you connect to the Cloud API. It
  takes the number off the API.
- Use a number that is not already used for personal WhatsApp.

## How to connect

The easy way is **Deploy → Channels → WhatsApp → Connect with Facebook**: you log in, pick your
business, choose or create a WhatsApp Business Account and number, and enter the code Meta sends.
This option opens to all businesses once Meta approves Erghi's app (review submitted
2026-12-01). If you do not see the button yet, you can still connect with a permanent access token
and phone number ID from your Meta Business dashboard; ask whoever manages your Meta account to
send you those two values, then follow [Set up a channel](./channel-setup.md#with-your-own-cloud-api-details).

## The 24-hour rule

WhatsApp only lets you send free-form replies within **24 hours of the customer's last message**.
After that, a person on your team can send an approved **message template** (a pre-approved
message, reviewed by Meta). Templates are under **Deploy → Channels → WhatsApp → Templates**.

## Check that it works

Message your WhatsApp number from another phone. The conversation should appear in
**Conversations**, and the assistant should answer from your knowledge base. If it does not, see
[FAQ](../faq.md).
