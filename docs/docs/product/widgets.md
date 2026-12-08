---
sidebar_position: 2
title: Chat widget
description: Create a widget, put it on your site, change how it looks, recognise signed-in visitors, and show proactive messages with campaigns.
---

# Chat widget

The widget is the chat bubble on your website. Each widget has its own settings and embed code. You
can have 1 widget on Free, 3 on Starter, 10 on Growth and as many as you need on Enterprise.

## Create a widget

Go to **Deploy → Widgets → Create Widget**.

| Setting | What it does |
|---|---|
| **Widget name** | For your team only. |
| **Allowed domain** | The site the widget runs on, such as `example.com`. Its subdomains are included. |
| **Welcome message** | The first message visitors see. Leave it empty to greet each visitor in their own language. |
| **Enable AI on this widget** | Off means every conversation goes straight to your team. |
| **Colours** | Use the workspace colours, or set a primary and secondary colour for this widget. |
| **Ask for name and email before the chat** | A short pre-chat form. Visitors can skip it unless you make a field required. Visitors your site signs in with an [identity token](#signed-in-visitors) skip it. |
| **Widget active** | Turn the widget off without removing the code from your site. |

Workspace-wide appearance (theme, position, corner radius) is under **Settings → Workspace → Widget
Defaults**. Each widget can override it. What visitors can do in the chat, such as attaching files
or rating AI replies with thumbs up or down, is under **Chat features** in the same place.

## Put it on your site

**Deploy → Widgets → Get Code** gives you the snippet. Paste it before the closing `</body>` tag
on every page where the widget should appear:

```html
<script src="https://chat.erghi.ai/widget.js" data-widget-id="your-widget-id" data-api-url="https://api.erghi.ai"></script>
```

This is exactly what **Get Code** produces, with your widget's ID. Keep `data-api-url`: the script
sends its requests to the address in that attribute and, without it, falls back to
`http://localhost:5080`, so on your site the chat would not connect.

Saved changes in the admin app reach your site within about a minute. You don't need to change the
snippet.

A Shopify app is [coming soon](./channels.md#shopify); until then, paste the snippet into your theme.

### Script tag options

You normally only need `data-widget-id`. The others override your workspace settings on that page.
An invalid value is ignored.

| Attribute | Description |
|---|---|
| `data-widget-id` | Required. Your widget's ID. |
| `data-api-url` | The API address, `https://api.erghi.ai`. Included in the snippet from **Get Code**. |
| `data-primary-color` | Hex colour, `#abc` or `#aabbcc`. |
| `data-theme` | `light`, `dark` or `auto` (follows the visitor's system setting). |
| `data-position` | `bottom-right` or `bottom-left`. |
| `data-title` | Name in the chat header. |
| `data-greeting` | First message when a visitor opens the chat. |
| `data-locale` | The widget's language, such as `ar` or `en`. Without it the widget uses the page's `lang`, then the browser's language. |
| `data-direction` | `auto` (default, right-to-left for Arabic), `ltr` or `rtl`. |
| `data-visitor-context` | JSON with details about the visitor, such as `{"plan":"pro"}`. The assistant can see it. Never put tokens or secrets here. |

### Control it from your own JavaScript

The script tag creates the widget as `window.erghiWidget` (lowercase `e`):

```js
window.erghiWidget.open();
```

| Method | What it does |
|---|---|
| `open()`, `close()`, `toggle()` | Open or close the chat window. |
| `identify(details)` | Add details about the visitor, such as name, email or plan. Merged with what's already set. |
| `setContext(details, merge = true)` | Replace (`merge = false`) or merge visitor details. |
| `getContext()` | Read the current visitor details. |
| `setIdentityToken(jwt)` | Tell Erghi who the signed-in visitor is. See [Signed-in visitors](#signed-in-visitors). |
| `setSecureContext(values, { ttlSeconds })` | Pass values only your integrations can use, such as the user's access token. |
| `clearSecureContext()` | Remove those values, for example when the user signs out. |
| `destroy({ clearSession })` | Remove the widget. Pass `{ clearSession: true }` on sign-out so the next person on a shared device can't reopen the conversation. |

To pass options the script tag can't carry (an identity token, an `onAction` callback, voice
handlers for a mobile app's web view), create the widget yourself instead. Load the script without
`data-widget-id`, then:

```html
<script src="https://chat.erghi.ai/widget.js"></script>
<script>
  const widget = new ErghiWidget({
    widgetId: 'your-widget-id',
    apiUrl: 'https://api.erghi.ai',
    identityToken: tokenFromYourServer,
    onAction: (action) => { /* see below */ },
  });
</script>
```

The widget is also on npm as [`@erghi-ai/widget`](https://www.npmjs.com/package/@erghi-ai/widget)
(`import ErghiWidget from '@erghi-ai/widget'`).

The widget also sends window events you can listen to: `erghi:action` (a reply button was tapped),
`erghi:identity-expired` (your identity token was rejected; send a fresh one) and
`erghi:context-required` (your integrations need fresh secure values).

## Content Security Policy

If your site sends a strict `Content-Security-Policy`, allow what the widget loads and calls. These
are the directives it needs, taken from the widget's source:

| Directive | Allow | Why |
|---|---|---|
| `script-src` | `https://chat.erghi.ai` | The `widget.js` script. |
| `connect-src` | `https://api.erghi.ai wss://api.erghi.ai` | The widget's requests (widget settings, translations, messages, uploads, voice notes) and its live connection, a SignalR WebSocket to `/hubs/visitor`. If the WebSocket is blocked, SignalR's HTTPS fallbacks use the same origin. |
| `style-src` | `'unsafe-inline'` | The widget adds its styles in a `<style>` element inside its own Shadow DOM. Without this the bubble appears unstyled. |
| `img-src` | `https:` | Your logo (an `https` address, which can be the file you uploaded, served from `api.erghi.ai`) and, with product cards on, product images from `cdn.shopify.com` or your own store's host. |

A policy that satisfies all of these, if you start from `default-src 'self'`:

```text
script-src 'self' https://chat.erghi.ai;
connect-src 'self' https://api.erghi.ai wss://api.erghi.ai;
style-src 'self' 'unsafe-inline';
img-src 'self' https:;
```

The widget does not load fonts, frames or media files, so it needs no `font-src`, `frame-src` or
`media-src`. Attachments show as file names, and the message sound is generated in the browser. Voice notes
use the microphone, which is a browser permission (and a `Permissions-Policy: microphone` header if you
set one), not a CSP directive; the recording is uploaded through the `connect-src` origin above.

## Signed-in visitors

If visitors sign in to your site or app, you can tell Erghi who they are. The assistant can then
act on that person's own data through your [API integrations](./integrations.md), and nobody can
pretend to be someone else.

1. Copy the **identity verification secret** from **Deploy → API integrations**. Keep it on your
   server only. It starts with `whsec_`. Use the whole string, including `whsec_`, as the signing key: do not strip the prefix or base64-decode it.
2. On your server, sign a JWT for the signed-in user with that secret (HS256, HS384 or HS512). It
   must contain `sub` (the user's ID in your system) and `exp`, at most 24 hours ahead.
3. Pass it to the widget with `identityToken` or `setIdentityToken(jwt)`.

Rules:

- A token without `exp`, or with `exp` more than 24 hours ahead, is rejected. There is no clock-skew
  allowance.
- The verified identity lasts until the token's `exp`. After that, actions that need it stop
  working until your app sends a fresh token. Mint one per session.
- The claims (other than `exp`, `iat`, `nbf`, `iss`, `aud`, `jti`) must stay under 4,096 characters.
- A token for a different user is refused for an existing conversation.
- If the token is invalid or expired (wrong secret, bad signature, no `exp`, `exp` too far ahead, no `sub`), the server answers `401` with `Invalid or expired identity token.` and does not create a conversation. When the widget gets that `401` while starting a chat, it logs a console warning, drops the token, fires an `erghi:identity-expired` event on `window`, and starts the chat as an anonymous visitor (once; if the widget asks for pre-chat details it shows that form first). This is in the widget source on `main` on 2026-12-08; an embed pinned to an older widget build may still fail instead. Treat the warning as a sign your token is wrong.

Never create the token in browser or app code. Anyone who has the secret can sign in as any of your
users.

## Reply buttons in your app

When [reply buttons](./ai-assistant.md#reply-buttons) are on, the assistant can show up to four
buttons under a reply. By default the widget sends a *reply* button's text as the visitor, opens
*link* buttons in a new tab and follows *app* links. To route app links yourself (for example
inside a Capacitor or React Native web view), handle them in `onAction` and return `true`:

```js
new ErghiWidget({
  widgetId: 'your-widget-id',
  onAction: (action) => {
    if (action.kind === 'app') {
      myRouter.open(action.url);
      return true;
    }
  },
});
```

## Campaigns

**Campaigns** (in the sidebar) show a message in the widget on the pages you choose, for example a discount on the
pricing page. A visitor's reply starts a normal conversation.

- **Pages**: a value starting with `/` is matched against the path, so `/pricing` works on every site
  the widget is on. Anything else is matched against the full address.
- **Delay**: how long the visitor is on the page before the message shows.
- **Time window** and **business hours**: when the campaign runs.

Campaign messages and page rules are public: anyone can read them from your widget, so don't put
private codes in them. Switching a campaign on needs the Starter plan or above.

## Satisfaction rating

Turn on **thumbs up and down** under AI replies in **Chat features**; totals appear on the dashboard.
For a survey at the end of a conversation, see [CSAT surveys](./reports.md#satisfaction-surveys-csat).

## Building your own chat UI

If you want a completely custom chat interface instead of the bubble, use one of the
[SDKs](../developers/sdks.md).
