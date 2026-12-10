---
title: Testing webhooks locally
description: Receive Erghi webhooks on your own machine with an ngrok or cloudflared tunnel.
---

# Testing webhooks locally

Erghi refuses webhook URLs that point at your own machine or a private network, on purpose: the server that sends webhooks must not be made to call internal addresses. A webhook URL must be `https://`, on port 443, with a public host name. `http://localhost:3000`, IP addresses and internal names such as `.local` or `.internal` are rejected with `400` (see the [URL rules](../api/webhooks.md)). The only exception is a development build of Erghi itself, which does not apply to `api.erghi.ai`.

To test on your laptop, put a tunnel in front of your local server. The tunnel gives you a public `https://` URL that forwards to a local port.

## With ngrok

1. Start your local webhook handler, for example on port 3000.
2. In another terminal run `ngrok http 3000`. ngrok prints a forwarding URL that starts with `https://`.
3. In Erghi open **Deploy → API integrations → Webhooks**, add that URL plus your handler's path, and choose events. Copy the signing secret.
4. Press **Send test event**. The request appears in your handler, and in ngrok's local inspector (by default at `http://127.0.0.1:4040`).

## With cloudflared

Run `cloudflared tunnel --url http://localhost:3000`. It prints a `https://` URL on `trycloudflare.com`; use it the same way.

## Checks

- Verify the signature on the **raw** request body, as in the [quick start](./quickstart.md#4-create-a-webhook-and-verify-its-signature). A tunnel passes the body through unchanged.
- A free tunnel URL usually changes each time you restart the tunnel, so update the endpoint's URL in Erghi when it does (`PUT /api/v1/webhooks/{id}` with a new `url`).
- Delete the endpoint when you are done: an endpoint whose tunnel is gone keeps failing and is switched off after repeated failures.
- Webhooks need the Starter plan or above.

What we verified: the URL rules above against `WebhookUrlRules` and `CustomDomainHostPolicy`, and that `ngrok http` takes a port. We did not run a tunnel against production. ngrok and cloudflared behavior (URL format, inspector address, restart behavior) is from their documentation and may change; check theirs.
