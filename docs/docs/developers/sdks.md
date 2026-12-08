---
sidebar_position: 1
title: SDKs
description: Official Erghi client libraries for JavaScript, React, Angular, Python, .NET, Flutter and Swift, and how to sign in with each.
---

# SDKs

The SDKs wrap the Erghi API for your own code: read and answer conversations, manage labels,
contacts and agents, pull insights, receive real-time events and verify webhooks. To put a chat on
your website you don't need an SDK; use the [chat widget](../product/widgets.md).

| Platform | Package | Install |
|---|---|---|
| JavaScript / TypeScript (Node.js and browsers) | [`@erghi-ai/sdk`](https://www.npmjs.com/package/@erghi-ai/sdk) | `npm install @erghi-ai/sdk` |
| React | [`@erghi-ai/react`](https://www.npmjs.com/package/@erghi-ai/react) | `npm install @erghi-ai/react @erghi-ai/sdk` |
| Angular | [`@erghi-ai/angular`](https://www.npmjs.com/package/@erghi-ai/angular) | `npm install @erghi-ai/angular` |
| Python 3.9+ | [`erghi-sdk`](https://pypi.org/project/erghi-sdk/) | `pip install erghi-sdk` |
| .NET | [`Erghi.SDK`](https://www.nuget.org/packages/Erghi.SDK) | `dotnet add package Erghi.SDK` |
| Flutter / Dart | [`erghi_sdk`](https://pub.dev/packages/erghi_sdk) | `flutter pub add erghi_sdk` |
| Swift (iOS, macOS) | [`erghi-sdk-swift`](https://github.com/ErghiPlatform/erghi-sdk-swift) | Swift Package Manager |
| Chat widget | [`@erghi-ai/widget`](https://www.npmjs.com/package/@erghi-ai/widget) | `npm install @erghi-ai/widget`, or the [script tag](../product/widgets.md#put-it-on-your-site) |

Always set the API address to `https://api.erghi.ai` in your own code. Before the releases listed
under [Upcoming SDK releases](#upcoming-sdk-releases) the JavaScript, Python and .NET SDKs default
to a local development server; from those releases on they default to `https://api.erghi.ai` and
derive the real-time hub address from it. Setting it explicitly is correct in both cases.

## Signing in

There are two ways to call Erghi from your code.

**As your workspace, with an API key** (server-side code, scripts, integrations). Create a key under
**Deploy → Agent API keys** with only the scopes it needs, and pass its client ID and secret. The
SDK exchanges them for a token, caches it and renews it for you. API keys are on the Growth and
Enterprise plans. See [API keys](../guides/CLIENT_CREDENTIALS_INTEGRATION.md) for scopes and what a
key can reach.

**As a teammate** (your own internal tools). Sign in with the teammate's Erghi email and password,
or pass an access token you already have. The token carries that person's role and permissions.

Never put a client secret or a teammate's password in a browser or mobile app that you ship to
customers.

:::note
Some SDKs also accept an `apiKey` option. Erghi does not use it for authentication; use a client ID
and secret, or an access token, as shown below.
:::

## JavaScript / TypeScript

```ts
import { ErghiClient } from '@erghi-ai/sdk';

const client = new ErghiClient({
  apiUrl: 'https://api.erghi.ai',
  clientId: process.env.ERGHI_CLIENT_ID,
  clientSecret: process.env.ERGHI_CLIENT_SECRET,
  // or: accessToken: '<a teammate access token>',
});

const summary = await client.insights.summary();
const labels = await client.inbox.listLabels();
```

The client exposes `auth`, `chat`, `inbox`, `contacts`, `insights`, `workforce`, `social`,
`workspace`, `replyEngines` and `agentRuntime`.

**Real-time events.** Call `client.connect()` and listen with `client.on(...)`, for example
`message.received`, `conversation.assigned`, `conversation.closed` and `user.typing`. Use
`joinConversation(id)` to follow one conversation.

**Webhooks.** `verifyWebhook(secret, headers, rawBody)` checks a [webhook](../product/integrations.md#webhooks)
signature and throws if it is invalid.

## React

```tsx
import { ErghiProvider, useErghi, useChat } from '@erghi-ai/react';

<ErghiProvider config={{ apiUrl: 'https://api.erghi.ai', accessToken }}>
  <App />
</ErghiProvider>;
```

`useErghi()` gives you the client, `useAuth()` the signed-in user, `useChat(conversationId)` a
conversation's messages, and `useWebSocket()` the real-time connection.

## Angular

Provide the configuration and use the services:

```ts
import { ERGHI_CONFIG, AuthService, ChatService } from '@erghi-ai/angular';

providers: [
  { provide: ERGHI_CONFIG, useValue: { apiUrl: 'https://api.erghi.ai' } },
];
```

`AuthService.login({ email, password })` signs a teammate in; `ChatService`, `InsightsService` and
`SignalRService` cover conversations, insights and real-time events.

## Python

```python
from erghi import ErghiClient

async with ErghiClient(
    api_url="https://api.erghi.ai",
    client_id=os.environ["ERGHI_CLIENT_ID"],
    client_secret=os.environ["ERGHI_CLIENT_SECRET"],
    # or: access_token="<a teammate access token>",
) as client:
    summary = await client.insights.summary()
    labels = await client.inbox.list_labels()
```

The client is async. Webhook signatures: `from erghi.webhooks import verify_webhook`, which raises a typed error for a bad signature or a stale timestamp.

## .NET

```csharp
using Erghi.SDK;

await using var client = new ErghiClient(new ErghiConfig
{
    ApiUrl = "https://api.erghi.ai",
    ClientId = Environment.GetEnvironmentVariable("ERGHI_CLIENT_ID"),
    ClientSecret = Environment.GetEnvironmentVariable("ERGHI_CLIENT_SECRET"),
    // or: AccessToken = "<a teammate access token>",
});

var summary = await client.Insights.SummaryAsync();
```

Webhook signatures: `ErghiWebhooks.Verify(...)` or `ErghiWebhooks.TryVerify(...)`.

## Flutter / Dart

```dart
import 'package:erghi_sdk/erghi_sdk.dart';

final client = ErghiClient(config: ErghiConfig(
  apiUrl: 'https://api.erghi.ai',
  clientId: clientId,
  clientSecret: clientSecret,
));

final summary = await client.insights.summary();
```

To act as a teammate instead, leave out the client ID and secret and sign in with
`client.auth.login(LoginRequest(email: ..., password: ...))`.

## Swift

Add `https://github.com/ErghiPlatform/erghi-sdk-swift` in Xcode (**File → Add Package
Dependencies**) or to your `Package.swift`.

```swift
import ErghiSDK

let client = ErghiClient(config: ErghiConfig(
    apiURL: URL(string: "https://api.erghi.ai")!,
    clientId: clientId,
    clientSecret: clientSecret
))

let summary = try await client.insights.summary()
```

To act as a teammate, sign in with `client.auth.login(LoginRequest(email: ..., password: ...))`.

## Upcoming SDK releases

Prepared on the SDK repository's `fix/sdk-sweep-2026-12-08` branch (2026-12-08), **not merged or
published yet** when this was written. Check the package registry for the version you are installing. Major
version bumps: JavaScript `3.0.0`, Python `3.0.0`, .NET `4.0.0`; the chat widget moves to `1.8.0`.

- **Default address.** `apiUrl` / `api_url` / `ApiUrl` defaults to `https://api.erghi.ai`, and the hub (WebSocket) address is derived from it.
- **Identity tokens.** New `createIdentityToken` (JavaScript), `create_identity_token` (Python) and `ErghiHmac.CreateIdentityToken` (.NET) sign the JWT that the widget and `POST /api/conversations` accept (see [Visitor identity](../API_REFERENCE.md)). `generateIdentityHash` and its equivalents are deprecated: the server verifies the JWT, not an HMAC hash. The identity secret is the whole `whsec_...` string.
- **Webhook verification.** `verifyWebhookSignature(rawBody, headers, secret)`, `verify_webhook_signature` and `ErghiHmac.VerifyWebhookSignature` check the Standard Webhooks headers `webhook-id`, `webhook-timestamp` and `webhook-signature` (see [Webhooks](../api/webhooks.md)).
- **JavaScript and Python** also gain `client.knowledge`, `client.webhooks` and `client.chat.createWidget` / `create_widget`.
- **Widget 1.8.0.** Shows the satisfaction-survey link when a conversation is closed, and turns links in bot and agent replies into clickable links.

The SDK READMEs in the repository carry the exact signatures; this page does not repeat them.

## See also

- [API reference](../API_REFERENCE.md): the endpoints behind the SDKs.
- [Inbox and contacts](../guides/INBOX_AND_CONTACTS.md): labels, notes, saved replies, contacts and
  notifications through the API.
- [Conversation Insights](../guides/CONVERSATION_INSIGHTS.md).
- [MCP server](../guides/MCP_SERVER.md): let Claude, Cursor or another AI assistant work in your
  workspace.
