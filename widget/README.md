# Erghi Widget

Official embeddable chat widget for the [Erghi Platform](https://erghi.ai) — vanilla TypeScript (no UI framework), using the official `@microsoft/signalr` client for real-time delivery.

## Installation

### Option 1: CDN (Easiest)

```html
<script
  src="https://chat.erghi.ai/widget.js"
  data-widget-id="YOUR_WIDGET_ID"
  data-api-url="https://api.erghi.ai"
  async
></script>
```

### Option 2: npm

```bash
npm install @erghi-ai/widget
```

```javascript
import ErghiWidget from '@erghi-ai/widget';

new ErghiWidget({
  widgetId: 'YOUR_WIDGET_ID'
});
```

### Option 3: Manual

```html
<script src="path/to/erghi-widget.min.js"></script>
<script>
  new ErghiWidget({
    widgetId: 'YOUR_WIDGET_ID'
  });
</script>
```

## Configuration

```javascript
new ErghiWidget({
  // Required
  widgetId: 'YOUR_WIDGET_ID',

  // Optional
  apiUrl: 'https://api.erghi.ai',  // Defaults to https://api.erghi.ai, or http://localhost:5080 when the page itself is on localhost. Set it for a self-hosted API (the hub URL is derived from it)
  theme: 'light',  // 'light' | 'dark' | 'auto'
  position: 'bottom-right',  // 'bottom-left' | 'bottom-right'
  primaryColor: '#007bff',  // Brand color
  greeting: 'Hi! How can we help?',  // Initial message
  title: 'Support',  // Panel header title
  autoOpen: false,  // Auto-open on load
  direction: 'auto'  // 'auto' | 'ltr' | 'rtl' — 'auto' follows the visitor's locale (RTL for Arabic)
});
```

`theme`, `position`, `primaryColor`, `title` and `greeting` are overrides. Left out, the widget
uses the workspace's settings from `GET /api/widgets/{id}/public` (which also supplies the logo,
the corner radius and the accent colour), then the built-in defaults. Invalid values are ignored.
The script-tag equivalents are `data-theme`, `data-position`, `data-primary-color`, `data-title`
and `data-greeting`.

If the API doesn't answer within 3 seconds the widget appears anyway, with the overrides and the
defaults, rather than leaving the page without chat.

### Voice

Two workspace settings (admin portal, AI settings → Voice) turn on voice in the widget; nothing in
the embed is needed:

- **Voice input** adds a microphone button. The visitor records up to 60 seconds; the clip is
  transcribed and sent as their message (the agent sees a "voice note" badge). The audio is not
  stored. Usage counts against the plan's monthly voice minutes.
- **Read replies aloud** adds a speaker button to each reply. Speech is generated on the visitor's
  device by the browser's own engine, so it costs nothing and the text never leaves the device. The
  reply's language is detected on the device where the browser supports it, so an Arabic answer on
  an English page is still read with an Arabic voice.

What the host page needs for the microphone:

1. **HTTPS.** Browsers only allow microphone access on secure pages (`localhost` is exempt).
2. **No policy blocking it.** If your site sends a `Permissions-Policy` header, it must allow the
   microphone for your own origin, e.g. `Permissions-Policy: microphone=(self)`;
   with `microphone=()` the visitor gets a "microphone blocked" message instead of recording.
3. **Inside an iframe**, the iframe needs `allow="microphone"`.

The visitor's browser asks for permission the first time they press the button. When a browser
can't record (no `MediaRecorder`) the button doesn't appear.

**Native apps.** In a Capacitor or other webview you can hand recording and speech to native
plugins:

```javascript
new ErghiWidget({
  widgetId: 'w_xxxxx',
  // Return the clip (WebM, Ogg, MP4/M4A or WAV, at most 60 s), or null if cancelled.
  recordAudio: async () => myRecorderPlugin.recordClip(),
  // `language` is the reply's BCP 47 code; resolve when speaking finishes.
  speak: (text, language) => TextToSpeech.speak({ text, lang: language }),
  stopSpeaking: () => TextToSpeech.stop(),
});
```

Without hooks the widget uses the webview's `MediaRecorder` and `speechSynthesis`. Either way, on iOS add
`NSMicrophoneUsageDescription` to `Info.plist`, and on Android declare `RECORD_AUDIO` and
`MODIFY_AUDIO_SETTINGS` in the manifest.

If the visitor sees "Microphone access is blocked" in an app, the webview refused the microphone
before any audio was recorded, so nothing reaches Erghi. Check, in order:

1. The manifest or `Info.plist` entry above is in the build that is installed.
2. **Android:** the app was granted the microphone at runtime. Capacitor asks for it when the page
   first requests the microphone; a plain `WebView` only does if your `WebChromeClient` handles
   `onPermissionRequest` and grants `RESOURCE_AUDIO_CAPTURE` after the runtime permission.
3. The user did not deny it earlier. After a denial, Android and iOS stop asking, and the user has
   to allow it in the device's settings for your app.

If you can't change the webview, pass `recordAudio` and record with a native plugin instead.

### Reply buttons

When the workspace turns on **Reply buttons** (admin portal → AI settings), the assistant can
add up to four buttons under a reply. The server checks every button against the workspace's
settings first; the widget renders labels as plain text and never opens `javascript:`,
`data:` or plain `http:` URLs.

| Kind | Default when tapped |
|---|---|
| `reply` | sends the button's text as the visitor's message |
| `handoff` | sends the label as the visitor's message, asking for a person |
| `link` | opens the `https` URL (an allowed host) in a new tab |
| `app` | navigates to the deep link (it starts with one of the workspace's app links) |

The host page gets each tap first, as a cancelable `erghi:action` window event and then the
`onAction` callback. Handle it there to route `app` deep links inside your own app:

```javascript
new ErghiWidget({
  widgetId: 'YOUR_WIDGET_ID',
  onAction: (action) => {
    if (action.kind === 'app') {
      router.navigateByUrl(action.url.replace('moneyfellows://', '/'));
      return true; // handled: the widget does nothing else
    }
    // return nothing to keep the default handling
  },
});

// or, without a reference to the config:
window.addEventListener('erghi:action', (e) => {
  if (e.detail.kind === 'app') { e.preventDefault(); openScreen(e.detail.url); }
});
```

After a tap the row is disabled (links stay tappable), and a newer message disables older rows.

### Product cards (Shopify)

When the workspace has a connected Shopify store, AI replies can carry a horizontal row of product
cards (image, title, price, struck-through compare-at price, an out-of-stock badge, View and Add to
cart). Nothing to configure in the widget. The server re-reads every field from the store catalog;
the widget re-checks it anyway: text is inserted as plain text, images load only from
`cdn.shopify.com` or the store's own host, and links must be https. Malformed cards are dropped.

Add to cart runs only when the widget is embedded on the store itself (`window.Shopify.shop` is set
and the product link's host equals `location.host`). It posts to `/cart/add.js`, shows "Added" and
dispatches `document.dispatchEvent(new CustomEvent('cart:refresh'))`, which themes can listen for to
refresh the cart drawer. Anywhere else, on failure, or for a product with several variants ("Choose
options"), the button opens the product page in a new tab.

### Proactive messages (campaigns)

Campaigns are set up in the Erghi dashboard (Campaigns, Starter plan and up); the widget needs
no configuration. It reads the live ones from the widget's public settings and, for a visitor
with no open conversation, shows the first one that matches the page after its delay: in the
chat, and in a note beside the closed launcher. Each campaign shows once per browser
(`localStorage` key `erghi:campaigns-seen:<widgetId>`).

Page matching ignores case and compares plain text: a value starting with `/` is compared with
the path, query and fragment (`/pricing` works on every domain the widget is embedded on),
anything else with the full address. Reading a campaign starts no conversation; the visitor's
first reply does, and links it to the campaign.

### Localization & RTL

The widget ships with built-in English, Arabic, Spanish, German, French and Dutch UI strings and full
right-to-left layout. With `direction: 'auto'` (the default) it detects the
visitor's locale from the `locale` option, `localStorage('erghi:locale')`, `<html lang>`, then
`navigator.languages` — Arabic visitors automatically get a mirrored RTL layout with
Arabic system messages, and a Dutch browser gets Dutch. Any other language shows English. Force a direction with `direction: 'rtl'` or the
`data-direction="rtl"` script attribute. Server-managed translations
(`/api/v1/i18n/translations?context=widget`) override the bundled strings.

Strings that carry a count (the "this chat will close in N minutes" notices) use each language's
plural rules through `Intl.PluralRules`: Arabic has six forms (دقيقة واحدة, دقيقتين, 3 دقائق, 11 دقيقة),
English, German, Spanish, French and Dutch have singular and plural. A server translation for a plain key
such as `widget.inactivity.warning` replaces the bundled forms; to override per form, send
`widget.inactivity.warning.one`, `.two`, `.few`, `.many` and `.other`.

## API Methods

```javascript
const widget = new ErghiWidget({ widgetId: 'YOUR_WIDGET_ID' });

// Open the chat window
widget.open();

// Close the chat window
widget.close();

// Toggle open/close
widget.toggle();

// Destroy the widget
widget.destroy();

// On sign-out: also forget the conversation on this device and clear the secure context,
// so the next user on a shared device can't reopen it
await widget.destroy({ clearSession: true });
```

## Signed-in users and integration calls

When your app has its own signed-in users, two things let Erghi's AI call your APIs on
that user's behalf without the visitor being able to pretend to be someone else.

```js
const widget = new ErghiWidget({
  widgetId: 'YOUR_WIDGET_ID',
  // A JWT your backend signs with the workspace's widget secret (HS256, `sub` and `exp`
  // required). Becomes {{identity.*}} in integration bindings and action policies.
  identityToken: await fetchErghiIdentityToken(),
  // Values the AI never sees, e.g. the user's own access token, bound as
  // {{secret.mf_access_token}}. Called again shortly before ttlSeconds runs out and
  // whenever an integration call needs fresh values, so the chat never restarts.
  secureContextProvider: async () => ({
    values: { mf_access_token: await auth.getAccessToken() },
    ttlSeconds: 900,
  }),
});

// Or push values yourself, e.g. right after your app refreshes its token:
await widget.setSecureContext({ mf_access_token: newToken }, { ttlSeconds: 900 });
await widget.setIdentityToken(newIdentityJwt);
await widget.clearSecureContext(); // on sign-out

// Without a provider, listen for the server asking for fresh values:
window.addEventListener('erghi:context-required', () => refreshAndPush());

// An identity JWT that is invalid or expired when the chat starts is dropped, and the
// conversation starts anonymously instead of failing. Attach a fresh one when you can:
window.addEventListener('erghi:identity-expired', async () =>
  widget.setIdentityToken(await auth.getErghiIdentityToken()));
```

Identity token rules (enforced by the server): sign with the workspace widget secret (used as the whole string, including its `whsec_` prefix), include `sub`
and `exp`, and set `exp` no more than 24 hours ahead (a longer-lived token is rejected). A stored
verified identity lapses at the token's `exp`; after that, tools that need `identity.*` stop
working until your app presents a fresh token.
Call `setIdentityToken()` with a new token before the old one expires (listen for
`erghi:identity-expired`).

Secure values are kept in memory only (never localStorage) and stored server-side
encrypted, with a TTL of 60 seconds to 24 hours.

## Examples

### Basic Usage

```html
<!DOCTYPE html>
<html>
<head>
  <title>My Website</title>
</head>
<body>
  <h1>Welcome!</h1>
  
  <!-- Erghi Widget -->
  <script src="https://chat.erghi.ai/widget.js"></script>
  <script>
    new ErghiWidget({
      widgetId: 'YOUR_WIDGET_ID',
      theme: 'light',
      primaryColor: '#ff6b6b',
      greeting: 'Welcome! Need any help?'
    });
  </script>
</body>
</html>
```

### Custom Styling

```javascript
new ErghiWidget({
  widgetId: 'YOUR_WIDGET_ID',
  theme: 'dark',
  primaryColor: '#8b5cf6',
  position: 'bottom-left'
});
```

### Auto-open Widget

```javascript
new ErghiWidget({
  widgetId: 'YOUR_WIDGET_ID',
  autoOpen: true,  // Opens immediately
  greeting: 'Hi there! 👋 How can we assist you today?'
});
```

### Programmatic Control

```javascript
const widget = new ErghiWidget({ widgetId: 'YOUR_WIDGET_ID' });

// Open after 5 seconds
setTimeout(() => {
  widget.open();
}, 5000);

// Close when user clicks a button
document.getElementById('closeChat').addEventListener('click', () => {
  widget.close();
});
```

### SPA Integration (React, Vue, Angular)

```javascript
// Initialize on component mount
useEffect(() => {
  const widget = new ErghiWidget({
    widgetId: 'YOUR_WIDGET_ID',
    theme: 'light'
  });

  // Cleanup on unmount
  return () => {
    widget.destroy();
  };
}, []);
```

### Mobile apps (Capacitor, Ionic, in-app webviews)

The widget runs unchanged inside a Capacitor webview. What to know:

- **Origins.** Capacitor pages load from `capacitor://localhost` (iOS) and `https://localhost`
  (Android). The widget's public endpoints and the visitor hub accept any origin without
  cookies, so there is nothing to allow-list.
- **Safe areas.** The launcher and the full-screen panel keep clear of the notch and home
  indicator using `env(safe-area-inset-*)`, which is only non-zero when the page opts in:

  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  ```

- **Keyboard.** The panel sizes itself with `100dvh`, so it follows the visible area when the
  keyboard opens. Keep the `@capacitor/keyboard` plugin's resize mode on `native` or `body`
  (not `none`), or the input can end up behind the keyboard.
- **Backgrounding.** The OS suspends the webview in the background and drops the socket. When the
  app returns to the foreground (or the device comes back online) the widget reconnects and
  fetches any replies that arrived meanwhile; no app code is needed.
- **Links.** Footer and source links open with `target="_blank"`. Capacitor opens links to other
  hosts in the system browser by default; don't add those hosts to `server.allowNavigation`, or
  they will replace your app's page.
- **Storage.** The open conversation is remembered in `localStorage`. iOS can clear webview
  storage when the device is low on space, which only means the visitor starts a new chat.
  When a user signs out, call `widget.destroy({ clearSession: true })` so the next user on the
  same device starts a new conversation.
- **Signed-in users.** Mint the identity token on your server, never in the app bundle; see
  [Signed-in users and integration calls](#signed-in-users-and-integration-calls).

## Features

✅ **Vanilla TypeScript** - No UI framework, bundles `@microsoft/signalr` for real-time delivery  
✅ **Lightweight** - ~23KB gzipped  
✅ **Real-time** - SignalR WebSocket connection  
✅ **Responsive** - Mobile-friendly design  
✅ **Customizable** - Match your brand colors  
✅ **TypeScript** - Full type definitions included  
✅ **Cross-browser** - Works on all modern browsers  

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Development

```bash
# Install dependencies
npm install

# Build for production
npm run build

# Development mode with watch
npm run dev

# Run tests
npm test
```

## License

MIT
