# Erghi JavaScript/TypeScript SDK

Official JavaScript/TypeScript SDK for the [Erghi Platform](https://erghi.ai).

## Installation

```bash
npm install @erghi-ai/sdk
# or
yarn add @erghi-ai/sdk
# or
pnpm add @erghi-ai/sdk
```

## Quick Start

`apiUrl` defaults to `https://api.erghi.ai`, and the real-time hub URL (`wsUrl`) is derived from
it. Set `apiUrl` only to point at a local or self-hosted stack.

### As your workspace, with an API key

For server-side code, scripts and integrations. Create a key in the Erghi dashboard under
**Deploy → Agent API keys** with only the scopes it needs, and pass its client ID and secret. The
client exchanges them for an access token at `POST /api/v1/auth/token`, caches it and renews it for
you. API keys are on the Growth and Enterprise plans.

```typescript
import { ErghiClient } from '@erghi-ai/sdk';

const client = new ErghiClient({
  apiUrl: 'https://api.erghi.ai',
  wsUrl: 'https://api.erghi.ai',
  clientId: process.env.ERGHI_CLIENT_ID,
  clientSecret: process.env.ERGHI_CLIENT_SECRET,
});

const summary = await client.insights.summary();
const labels = await client.inbox.listLabels();
```

### As a teammate

For your own internal tools. Pass an access token you already have, or sign in with the teammate's
Erghi email and password. The token carries that person's role and permissions.

```typescript
const client = new ErghiClient({
  apiUrl: 'https://api.erghi.ai',
  wsUrl: 'https://api.erghi.ai',
  accessToken: '<a teammate access token>',
});

// or, without a token:
// await client.auth.login({ email: 'teammate@example.com', password: '...' });

// Real-time events
client.connect();
client.on('message.received', (data) => console.log('New message:', data));
client.on('user.typing', (data) => console.log('Typing...', data));
```

Never put a client secret or a teammate's password in a browser or mobile app that you ship to
customers. To chat as a website visitor, see [Chatting as the end user](#chatting-as-the-end-user-visitor).

The `apiKey` option is not used for authentication: it is sent as an `X-API-Key` header that the
platform ignores. Use a client ID and secret, or an access token.

## Authentication

### Register

```typescript
const response = await client.auth.register({
  email: 'user@example.com',
  password: 'SecurePassword123!',
  firstName: 'John',
  lastName: 'Doe',
});
```

### Login

```typescript
const response = await client.auth.login({
  email: 'user@example.com',
  password: 'SecurePassword123!',
});
```

### Refresh Token

```typescript
const response = await client.auth.refresh('refresh-token');
```

### Logout

```typescript
await client.auth.logout();
```

## Chat Operations

### Create Conversation

```typescript
const conversation = await client.chat.createConversation('widget-id', {
  customData: 'value',
});
```

### Chatting as the end user (visitor)

`createConversation` returns a per-conversation `visitorToken` and the client keeps it.
Every later call for that conversation (messages, attachments, the visitor hub, identity
and secure context) sends it as `X-Visitor-Token` automatically. To resume a conversation
after a reload, persist `conv.id` and `conv.visitorToken` yourself and call
`client.setVisitorToken(id, token)`.

```typescript
const client = new ErghiClient({ apiUrl: 'https://api.erghi.ai' }); // no credentials
const conv = await client.chat.createConversation(widgetId, { locale: 'ar' }, { identityToken });

client.on('message.received', (m) => render(m));      // agent and AI replies
client.on('context.required', () => refreshSession());  // an integration needs fresh context
await client.connectVisitor(conv.id);

await client.chat.sendMessage({ conversationId: conv.id, content: 'When is my next payout?' });
await client.chat.sendMessage({ conversationId: conv.id, content: 'Receipt', attachments: [file] });
const history = await client.chat.getMessages(conv.id);
```

`closeConversation` and `markAsRead` are operator calls: use a teammate's access token, or an API key's `clientId` and `clientSecret` for everything except `markAsRead`.

### Signed-in users and integration calls

```typescript
// identityToken: a JWT your backend signs with the workspace's widget secret.
const conv = await client.chat.createConversation(widgetId, { locale: 'ar' }, { identityToken });

// Values the AI never sees (bound in integrations as {{secret.<key>}}). Call again
// whenever your app refreshes its token; the conversation keeps going.
await client.chat.setSecureContext(conv.id, { mf_access_token: token }, { ttlSeconds: 900 });
await client.chat.attachIdentityToken(conv.id, freshIdentityJwt);
await client.chat.clearSecureContext(conv.id);
```

Identity token rules (enforced by the server): sign with the workspace widget secret, include `sub`
and `exp`, and set `exp` no more than 24 hours ahead (a longer-lived token is rejected). A stored
verified identity lapses at the token's `exp`; after that, tools that need `identity.*` stop
working until your app presents a fresh token.

### Send Message

```typescript
const message = await client.chat.sendMessage({
  conversationId: 'conversation-id',
  content: 'Hello!',
});
```

### Send Message with Attachments

```typescript
const file = document.getElementById('file-input').files[0];

const message = await client.chat.sendMessage({
  conversationId: 'conversation-id',
  content: 'Here is the file',
  attachments: [file],
});
```

### Send a Voice Note

Visitors can send a recorded clip instead of typing, when the workspace has voice input turned on
(admin portal, AI settings → Voice). The platform transcribes it and posts the transcript as the
visitor's message, marked `source: 'voice'`; the audio itself is not stored.

```typescript
// A clip from MediaRecorder or a native recorder: WebM, Ogg, MP4/M4A, MP3 or WAV,
// at most 60 seconds and 2 MB.
const message = await client.chat.sendVoiceMessage(conv.id, clip);
console.log(message.content); // the transcript
```

It is visitor-only, so the conversation must have been created (or resumed with
`setVisitorToken`) by this client. Failures carry the platform's code in `error.details.code`:
`voice_disabled` (turned off for the workspace), `voice_no_speech` (nothing audible),
`voice_too_large`, `voice_unsupported_type`, `voice_unavailable` (try again later). The
workspace's monthly voice minutes running out arrives as a `RateLimitError`.

### Get Messages

```typescript
const response = await client.chat.getMessages('conversation-id', {
  page: 1,
  limit: 50,
  sort: 'createdAt',
  order: 'desc',
});

console.log(`Total messages: ${response.total}`);
response.data.forEach((message) => {
  console.log(`${message.sender}: ${message.content}`);
});
```

## WebSocket Real-time Events

```typescript
// Connect to WebSocket
client.connect();

// Listen for new messages
client.on('message.received', (message) => {
  console.log('New message:', message);
});

// Listen for typing indicators
client.on('user.typing', ({ conversationId, userId }) => {
  console.log(`User ${userId} is typing in conversation ${conversationId}`);
});

// Listen for conversation assignment
client.on('conversation.assigned', ({ conversationId, agentId }) => {
  console.log(`Conversation ${conversationId} assigned to agent ${agentId}`);
});

// Send typing indicator
client.chat.sendTyping('conversation-id');

// Disconnect
client.disconnect();
```

### Mobile apps (Capacitor)

On a visitor connection (`connectVisitor`), the client restarts the hub when a suspended webview
returns to the foreground, comes back online or is restored from the back/forward cache, then
emits `conversation.resumed`. Reload the messages then, because replies sent while the app was
suspended never reached the socket:

```typescript
client.on('conversation.resumed', async ({ conversationId }) => {
  const messages = await client.chat.getMessages(conversationId);
  render(messages);
});
```

## Identity Verification & Webhooks (Server-Side)

`createIdentityToken` and `verifyWebhookSignature` are stateless helpers exported from the
package root; they don't need an `ErghiClient` instance. Only call them from your backend. Never
ship your widget identity secret or webhook secret to the browser.

```typescript
import { createIdentityToken, verifyWebhookSignature } from '@erghi-ai/sdk';

// On your server, after the user logs in. The secret is the widget identity secret from the
// dashboard, used as the WHOLE string exactly as shown, including its `whsec_` prefix.
const identityToken = createIdentityToken(currentUser.id, process.env.ERGHI_WIDGET_SECRET!, {
  expiresInSeconds: 3600,                      // the server rejects more than 24 hours
  claims: { email: currentUser.email },        // becomes {{identity.email}}
});
// Hand `identityToken` to the widget (`data-identity-token` / `identityToken`) or to
// `client.chat.createConversation(widgetId, {}, { identityToken })`.

// In your webhook handler. Use the raw body, not the parsed JSON. Erghi signs deliveries with
// the Standard Webhooks headers webhook-id, webhook-timestamp and webhook-signature.
app.post('/webhooks/erghi', express.text({ type: '*/*' }), (req, res) => {
  if (!verifyWebhookSignature(req.body, req.headers, process.env.ERGHI_WEBHOOK_SECRET!)) {
    return res.status(401).send('Invalid signature');
  }
  const event = JSON.parse(req.body);
  // ... handle event
  res.sendStatus(200);
});
```

`verifyWebhook(secret, headers, rawBody)` does the same check but throws a typed reason (bad
signature, stale timestamp) instead of returning a boolean.

`generateIdentityHash` is deprecated: superseded by signed identity tokens (`createIdentityToken`);
the hash still works for GUID visitor ids. It is kept so existing code compiles.

## Widgets, knowledge base and webhooks

```typescript
const widget = await client.chat.createWidget({
  name: 'Support', slug: 'support',
  configuration: { allowedDomains: ['https://shop.example.com'] },
});

await client.knowledge.addDocument({ title: 'Returns', content: 'Returns are accepted within 30 days...' });
const hits = await client.knowledge.search('refund policy');

const hook = await client.webhooks.create({ url: 'https://example.com/hooks/erghi', eventTypes: ['conversation.created'] });
// hook.secret (whsec_...) is returned once. Store it for verifyWebhookSignature.
```

With an API key, knowledge calls need the `configure_ai` scope and webhook calls need `manage_integrations` (the names shown when you create the key under Agent keys in the admin portal). A signed-in teammate needs the matching permission.

## Workspace Management

```typescript
// List workspaces
const workspaces = await client.workspace.list();

// Create workspace
const workspace = await client.workspace.create({
  name: 'My Company',
  companyWebsite: 'https://example.com', // optional
});

// Switch workspace
client.workspace.switchWorkspace('workspace-id');
```

## Reply Engine (your own agent answers visitors)

Bind an agent of your own to a widget so it answers visitors instead of Erghi AI. The workspace always comes from your credential, never from a parameter.

```ts
import { ErghiClient } from '@erghi-ai/sdk';

const admin = new ErghiClient({ apiUrl: 'https://api.erghi.ai', accessToken: teammateToken });
const engine = await admin.replyEngines.create({
  name: 'Support agent',
  mode: 'Webhook',
  url: 'https://agent.example.com/erghi',
});
console.log(engine.secret); // whsec_..., shown once: store it
await admin.replyEngines.setWidgetBinding('<widget-id>', { default: engine.id });
```

Webhook mode: verify the RAW body, then answer with an API key that holds `agent:runtime`:

```ts
import { ErghiClient, parseTurnWebhook, WebhookVerificationError } from '@erghi-ai/sdk';

const agent = new ErghiClient({ apiUrl: 'https://api.erghi.ai', clientId, clientSecret });

app.post('/erghi', express.raw({ type: '*/*' }), async (req, res) => {
  try {
    const turn = parseTurnWebhook(process.env.ERGHI_WEBHOOK_SECRET!, req.headers, req.body);
    await agent.agentRuntime.typing(turn.turn_id);
    await agent.agentRuntime.reply(turn.turn_id, {
      idempotency_key: `${turn.turn_id}-1`,
      messages: [{ content: 'Hello from my agent' }],
    });
    res.sendStatus(202);
  } catch (e) {
    res.sendStatus(e instanceof WebhookVerificationError ? 401 : 500);
  }
});
```

Live connection mode keeps a SignalR connection open, reconnects on its own and re-requests open turns after a reconnect:

```ts
const runtime = agent.createAgentRuntimeClient('<engine-id>', { lastSequence: loadSavedSequence() });
runtime.on('turnRequested', async (turn) => {
  const result = await runtime.replyComplete(turn.turn_id, {
    idempotency_key: `${turn.turn_id}-1`,
    messages: [{ content: 'Hello' }],
  });
  if (!result.ok) console.warn('refused', result.code); // e.g. turn_closed
  saveSequence(runtime.lastSequence);
});
await runtime.start();
```

A turn that ended answers 409 (`ErghiApiError` with `errorCode` `turn_closed` or `turn_superseded`): stop work on it.

## Inbox and Contacts

Workspace operations: use a signed-in teammate's access token on your server (workspace API keys cannot hold these permissions), never in a visitor's browser. The workspace comes from the credential. Contacts, notifications and `unassign` need platform PR #256; see the Inbox and contacts guide (`docs/docs/guides/INBOX_AND_CONTACTS.md` in erghi-sdks).

```typescript
const { labels } = await client.inbox.listLabels();
const vip = await client.inbox.createLabel({ name: 'VIP', color: '#d97706' });
await client.inbox.addConversationLabel(conversationId, vip.id);
await client.inbox.createCannedResponse({ shortCode: 'hi', content: 'Hello! How can I help?' });

const page = await client.contacts.list({ search: 'ann', pageSize: 20 }); // requires #256
await client.contacts.block(page.items[0].id);
```

## Workforce and Social Inbox

Workspace operations, like the inbox: use a server-side credential, never a visitor's browser. The workspace comes from the credential, never from a parameter. Server error codes are on `error.details.code`.

```typescript
// Workforce (an API key with manage_workforce can read the board and write the setup)
const live = await client.workforce.getLive();
const reason = await client.workforce.createAwayReason({ name: 'Lunch', maxMinutes: 60, reassignChats: false });
// A partial update: only what you set is sent. 0 turns a timer off.
await client.workforce.updateSettings({ idleAwayMinutes: 10, signOutAfterHoursMinutes: 0 });
const report = await client.workforce.getAgentPerformanceReport({ from: '2026-11-01', to: '2026-11-30', timeZone: 'Africa/Cairo' });

// A signed-in teammate (member token): own status and chat offers
await client.workforce.setMyStatus({ state: 'away', reasonId: reason.id });
const offers = await client.workforce.listMyOffers();
if (offers.length) await client.workforce.acceptOffer(offers[0].offerId);

// Social inbox (Facebook and Instagram)
const comments = await client.social.listComments({ needsAttention: true, pageSize: 20 });
await client.social.replyToComment(comments.items[0].id, 'Thanks for asking! Check our help centre.');
await client.social.updateConnectionSettings(connectionId, { autoHideAbuse: true });
```

Connecting a Facebook Page or Instagram account is a browser-only Meta login: do it in the admin portal. To reply to a comment, use `replyToComment` or `privateReplyToComment`; sending to a comment conversation through the ordinary message call is refused with `use_comment_reply`.

## Error Handling

```typescript
import {
  AuthenticationError,
  ValidationError,
  RateLimitError,
  NetworkError,
  NotFoundError,
} from '@erghi-ai/sdk';

try {
  await client.auth.login({ email: 'invalid', password: 'wrong' });
} catch (error) {
  if (error instanceof AuthenticationError) {
    console.error('Login failed:', error.message);
  } else if (error instanceof ValidationError) {
    console.error('Validation errors:', error.details);
  } else if (error instanceof RateLimitError) {
    console.error(`Rate limited. Retry after ${error.retryAfter}s`);
  } else if (error instanceof NetworkError) {
    console.error('Network error:', error.message);
  } else if (error instanceof NotFoundError) {
    console.error('Resource not found');
  }
}
```

## TypeScript Support

The SDK is written in TypeScript and includes full type definitions:

```typescript
import type {
  User,
  Message,
  Conversation,
  AuthResponse,
  PaginatedResponse,
} from '@erghi-ai/sdk';

const user: User = await client.auth.me();
const messages: PaginatedResponse<Message> = await client.chat.getMessages('conv-id');
```

## Configuration

```typescript
const client = new ErghiClient({
  // API base URL (default: https://api.erghi.ai)
  apiUrl: 'https://api.erghi.ai',

  // Real-time hub base URL; the client connects to {wsUrl}/hubs/chat
  // (default: derived from apiUrl)
  wsUrl: 'https://api.erghi.ai',

  // An API key's client ID and secret, exchanged for a token automatically
  clientId: process.env.ERGHI_CLIENT_ID,
  clientSecret: process.env.ERGHI_CLIENT_SECRET,

  // Or: a teammate's access token (JWT)
  // accessToken: '<a teammate access token>',
  
  // Request timeout in milliseconds (default: 30000)
  timeout: 30000,
  
  // Enable debug logging (default: false)
  debug: true,
});
```

## Browser Usage

There is no CDN bundle of this SDK. Install it from npm and use a bundler (Vite, webpack, esbuild):

```bash
npm install @erghi-ai/sdk
```

(For the chat widget on a web page you do not need the SDK: use the script tag from the widget README, `https://chat.erghi.ai/widget.js`.)

## Node.js Usage

```javascript
const ErghiClient = require('@erghi-ai/sdk').default;

const client = new ErghiClient({
  apiUrl: 'https://api.erghi.ai',
  clientId: process.env.ERGHI_CLIENT_ID,
  clientSecret: process.env.ERGHI_CLIENT_SECRET,
});
```

## License

MIT
