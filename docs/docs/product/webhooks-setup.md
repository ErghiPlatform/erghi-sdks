---
sidebar_position: 7
title: Set up an outgoing webhook
description: Send Erghi events to your own server, step by step, and check that they arrive.
---

# Set up an outgoing webhook

A webhook makes Erghi call your server when something happens, such as a new conversation or a
breached SLA. Webhooks need the Starter plan or above, and a workspace can have up to 10 endpoints.
The event list, signature check and retry rules are in [Webhooks](./integrations.md#webhooks).

1. Create a public HTTPS endpoint on your server that reads the raw request body and answers `200`
   quickly.
2. In Erghi open **Deploy → API integrations → Webhooks** and add the endpoint's URL and the events you want.
3. Copy the **signing secret** when it is shown. It is shown once; **Rotate secret** replaces it.
4. In your endpoint, verify every request with the `webhook-id`, `webhook-timestamp` and
   `webhook-signature` headers before trusting it. The [JavaScript SDK](../developers/sdks.md) has a
   `verifyWebhook` helper.
5. Press **Send test event**. Your server should receive a `webhook.test` event.
6. Open **Recent deliveries** to see each attempt, its status and your server's response.
   You can **Resend** one.

If your server keeps failing, the endpoint is switched off after 5 deliveries in a row fail for
good, or at once if it answers `410 Gone`. Fix it and turn it back on.
