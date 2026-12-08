---
title: Developer quick start
description: From an API key to a widget, a knowledge document, a signed webhook, identified visitors and a reply, with curl, JavaScript and Python.
---

# Developer quick start

This page takes you from nothing to a working integration using only the HTTP API. Every call below was
checked against the Erghi backend source on 2026-12-08. Replace the placeholders in `<angle brackets>`.

The API lives at `https://api.erghi.ai`. The JavaScript examples use Node 18+ (built-in `fetch`) and the Python
examples use the `requests` package.

## 1. Create an API key and get a token

API access needs a plan that includes it (the create call answers `403 plan_api_access_required` otherwise).

In the admin app open **Deploy → Agent API keys → Create key** and give the key the scopes this page uses:
`chat:read`, `chat:write`, `manage_widgets`, `configure_ai` and `manage_integrations`. Copy the `clientId` and
`clientSecret`; the secret is shown once. See the [API keys guide](../guides/CLIENT_CREDENTIALS_INTEGRATION.md)
for scopes and expiry (the form pre-fills 90 days; the API default is no expiry).

Exchange the key for a token. The token lasts 2 hours (`expires_in: 7200`).

```bash
curl -s -X POST https://api.erghi.ai/api/v1/auth/token \
  -d grant_type=client_credentials \
  -d client_id=<clientId> \
  -d client_secret=<clientSecret>
# {"access_token":"eyJ...","token_type":"Bearer","expires_in":7200}
```

```js
const res = await fetch('https://api.erghi.ai/api/v1/auth/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
});
const { access_token } = await res.json();
const auth = { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' };
```

```python
import requests
BASE = "https://api.erghi.ai"
r = requests.post(f"{BASE}/api/v1/auth/token", json={
    "grant_type": "client_credentials", "client_id": CLIENT_ID, "client_secret": CLIENT_SECRET})
r.raise_for_status()
auth = {"Authorization": f"Bearer {r.json()['access_token']}"}
```

The examples below reuse `$TOKEN` (curl), `auth` (JS and Python).

## 2. Create a widget with allowed domains

Only websites listed in `allowedDomains` can start conversations with the widget. A domain also covers its
subdomains. Give bare host names: no `https://`, no paths, no spaces, no wildcards (up to 20 domains).

```bash
curl -s -X POST https://api.erghi.ai/api/widgets \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Website chat","slug":"website-chat","configuration":{"allowedDomains":["example.com"]}}'
```

```js
const widget = await (await fetch('https://api.erghi.ai/api/widgets', {
  method: 'POST', headers: auth,
  body: JSON.stringify({ name: 'Website chat', slug: 'website-chat',
    configuration: { allowedDomains: ['example.com'] } }),
})).json();
console.log(widget.id);
```

```python
widget = requests.post(f"{BASE}/api/widgets", headers=auth, json={
    "name": "Website chat", "slug": "website-chat",
    "configuration": {"allowedDomains": ["example.com"]}}).json()
print(widget["id"])
```

The answer is `201` with the widget (`id`, `slug`, `isActive`, `configuration`, ...). A slug that starts with
`shopify-` is reserved. Embed it with the script tag from [Widgets](../product/widgets.md); keep its `data-api-url`
attribute.

## 3. Add a knowledge document and search it

```bash
curl -s -X POST https://api.erghi.ai/api/v1/rag/documents/ingest \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"Returns","content":"You can return any item within 30 days."}'

curl -s -G https://api.erghi.ai/api/v1/rag/search \
  -H "Authorization: Bearer $TOKEN" --data-urlencode "query=how long do I have to return something"
```

```js
await fetch('https://api.erghi.ai/api/v1/rag/documents/ingest', { method: 'POST', headers: auth,
  body: JSON.stringify({ title: 'Returns', content: 'You can return any item within 30 days.' }) });
const hits = await (await fetch('https://api.erghi.ai/api/v1/rag/search?query=' +
  encodeURIComponent('how long do I have to return something'), { headers: auth })).json();
```

```python
requests.post(f"{BASE}/api/v1/rag/documents/ingest", headers=auth,
              json={"title": "Returns", "content": "You can return any item within 30 days."})
hits = requests.get(f"{BASE}/api/v1/rag/search", headers=auth,
                    params={"query": "how long do I have to return something"}).json()
```

`title` and `content` are required (`400` otherwise). The responses of `/api/v1/rag/*` are passed through from the
AI service and use **snake_case** field names, unlike most of the API.

## 4. Create a webhook and verify its signature

The endpoint URL must be `https://`, on port 443, with a public host name. To test from your laptop, expose your
server with a tunnel such as ngrok or cloudflared and use its `https://` address. See
[Endpoint URL rules](../product/integrations.md#endpoint-url-rules). Creating a webhook needs the
`manage_integrations` scope and also `chat:read` on the key, and a plan with webhooks.

```bash
curl -s -X POST https://api.erghi.ai/api/v1/webhooks \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"url":"https://abc123.ngrok.app/erghi-webhook","description":"quick start","eventTypes":["conversation.created","message.created"]}'
# 201 {"endpoint":{...},"secret":"whsec_..."}   <- the secret is returned only this once
```

Save the `secret`. Each delivery carries three headers:

- `webhook-id`: the event id (the same on every retry).
- `webhook-timestamp`: Unix seconds when this attempt was sent.
- `webhook-signature`: `v1,` followed by the base64 HMAC-SHA256 of `{webhook-id}.{webhook-timestamp}.{raw body}`.

The HMAC key is the **base64-decoded part of the secret after `whsec_`**. This is different from the identity
secret in step 5, which is used as plain text. Verify against the raw bytes of the body, before parsing it.

```js
import crypto from 'node:crypto';
import express from 'express';

const secret = process.env.ERGHI_WEBHOOK_SECRET; // "whsec_..."
const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');

function verify(headers, rawBody) {
  const id = headers['webhook-id'], ts = headers['webhook-timestamp'];
  if (!id || !ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = crypto.createHmac('sha256', key).update(`${id}.${ts}.${rawBody}`).digest('base64');
  return String(headers['webhook-signature']).split(' ').some((s) => {
    const [v, sig] = s.split(',');
    return v === 'v1' && sig && sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  });
}

const app = express();
app.post('/erghi-webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!verify(req.headers, req.body.toString('utf8'))) return res.sendStatus(400);
  const event = JSON.parse(req.body.toString('utf8')); // { id, type, api_version, created_at, workspace_id, data }
  res.sendStatus(200); // answer 2xx within 10 seconds
});
app.listen(3000);
```

```python
import base64, hashlib, hmac, os, time
from flask import Flask, request

key = base64.b64decode(os.environ["ERGHI_WEBHOOK_SECRET"].removeprefix("whsec_"))
app = Flask(__name__)

def verify(headers, raw: bytes) -> bool:
    wid, ts = headers.get("webhook-id"), headers.get("webhook-timestamp")
    if not wid or not ts or abs(time.time() - int(ts)) > 300:
        return False
    signed = f"{wid}.{ts}.".encode() + raw
    expected = base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()).decode()
    for part in headers.get("webhook-signature", "").split(" "):
        version, _, sig = part.partition(",")
        if version == "v1" and hmac.compare_digest(sig, expected):
            return True
    return False

@app.post("/erghi-webhook")
def hook():
    if not verify(request.headers, request.get_data()):
        return "", 400
    event = request.get_json()
    return "", 200
```

Send a test delivery to check your endpoint: `POST /api/v1/webhooks/{id}/test`. It sends a `webhook.test` event
(which you do not subscribe to) and answers with how your server responded. The `webhook.test` body is stored, and
you can read it with `GET /api/v1/webhooks/deliveries/{deliveryId}`. The JavaScript SDK's `verifyWebhook` helper
does the same check; see [Webhooks](../product/integrations.md#webhooks).

## 5. Identify signed-in visitors

Your backend signs a short-lived JWT for the signed-in user and hands it to the widget.

1. Copy the **identity verification secret** from **Deploy → API integrations**. It starts with `whsec_`.
   **Use the whole string, prefix included, as the HS256 key, as plain text** (do not strip `whsec_` and do not
   base64-decode it). Only admins who can manage integrations can see it.
2. Sign a token with `sub` (your user's id) and `exp` no more than 24 hours ahead.

```js
import jwt from 'jsonwebtoken';
const identityToken = jwt.sign({ sub: 'user-42', email: 'ada@example.com', name: 'Ada' },
  process.env.ERGHI_IDENTITY_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
```

```python
import jwt, time  # PyJWT
identity_token = jwt.encode(
    {"sub": "user-42", "email": "ada@example.com", "name": "Ada", "exp": int(time.time()) + 3600},
    os.environ["ERGHI_IDENTITY_SECRET"], algorithm="HS256")
```

3. Give it to the widget with `identityToken` or `setIdentityToken(token)`
   ([Signed-in visitors](../product/widgets.md#signed-in-visitors)).

A bad token (wrong secret, expired, no `exp`, no `sub`) makes the server answer `401 Invalid or expired identity token.`
and no conversation is created by that call. The current widget source handles this `401` by logging a console
warning, dropping the token and starting the chat anonymously (see
[Signed-in visitors](../product/widgets.md#signed-in-visitors)); a warning like that means the token is wrong. See
[Visitor identity](../API_REFERENCE.md#visitor-identity) for the raw calls.

## 6. Read conversations and reply

A key reaches conversations through `/api/v1/agent/conversations` (`chat:read` to read, `chat:write` to send).
Lists take `page` (from 1) and `limit` (1 to 100) and answer `{ data, total, page, limit, totalPages }`.

```bash
curl -s "https://api.erghi.ai/api/v1/agent/conversations?limit=20" -H "Authorization: Bearer $TOKEN"
curl -s https://api.erghi.ai/api/v1/agent/conversations/<conversationId>/messages -H "Authorization: Bearer $TOKEN"
curl -s -X POST https://api.erghi.ai/api/v1/agent/conversations/<conversationId>/messages \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"content":"Thanks for waiting, I have sorted it out."}'
```

```js
const list = await (await fetch('https://api.erghi.ai/api/v1/agent/conversations?limit=20', { headers: auth })).json();
const id = list.data[0].id;
await fetch(`https://api.erghi.ai/api/v1/agent/conversations/${id}/messages`, {
  method: 'POST', headers: auth, body: JSON.stringify({ content: 'Thanks for waiting, I have sorted it out.' }) });
```

```python
conv = requests.get(f"{BASE}/api/v1/agent/conversations", headers=auth, params={"limit": 20}).json()["data"][0]
requests.post(f"{BASE}/api/v1/agent/conversations/{conv['id']}/messages", headers=auth,
              json={"content": "Thanks for waiting, I have sorted it out."})
```

The reply is recorded as an agent message with no teammate behind it. On a WhatsApp conversation outside the
24-hour window the send is refused with `409`. Errors, rate limits and the other envelope shapes are in the
[API reference](../API_REFERENCE.md#errors).
