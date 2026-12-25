## 1.11.1 (2026-12-25)

- Fixed: a sent message shows in the chat, and the input clears, the moment the visitor presses Enter. The first message used to wait for the conversation to be created, and every message for `secureContextProvider`. The bubble is slightly faded until the server has it; if it cannot be sent it gets the Retry button.
- Fixed: pressing Enter twice during that wait could send the message twice or start two conversations. Messages now go out one at a time, in order.

## 1.11.0 (2026-12-23)

- New: the file button offers voice recordings (MP3, M4A, OGG, OPUS, AAC, WAV, FLAC, AMR), video (MP4, MOV, WebM), Word, Excel, PowerPoint and CSV files, next to the images, PDF and TXT it already had. HEIC, .doc and .xls stay out because the platform refuses them. The size limit is still the workspace plan's.
- Fixed: a file the device gives no type to (a .docx on a computer without Office, for example) is uploaded under the type of its extension instead of being refused.
- Fixed: on a page that does not declare UTF-8, the widget's Arabic text and icons were garbled. The built file is now plain ASCII, so the page's encoding no longer matters.

## 1.10.0 (2026-12-11)

- Change: the widget reads the envelope. An upload failure shows `message` (then `error_description`, then `error`), so an older server that put a code in `error` no longer shows the code; the error `code` falls back to a code-shaped `error`. No behaviour change against the new envelope.

## 1.9.0 (2026-12-10)

- Fixed: counts are worded with each language's real plural rules (`Intl.PluralRules`). The "this chat will close in N minutes" notices said "N min" in every language; Arabic now reads دقيقة واحدة, دقيقتين, 3 دقائق, 11 دقيقة, and English, Spanish, German, French and Dutch use the singular and plural of "minute". Plural variants are keys like `widget.inactivity.warning.few`; a server translation of the plain key still overrides them.
- Dutch (nl) was already bundled; this release adds a test that every bundled language defines all 73 keys and every plural form it needs, and checks Dutch is picked from `locale`, `erghi:locale`, `<html lang>` and `navigator.languages`.
- Fixed: the language is read as a proper BCP 47 tag. A three-letter language such as `fil` was cut to `fi` and got Finnish handling; it is now kept whole and falls back to English.
- Changed: the widget no longer reads `localStorage['ui-language']` from the host page. That key belongs to the Erghi admin portal, so a customer site using it for its own purpose could change the widget's language. Use the `locale` option, `erghi:locale`, `<html lang>` or the browser language.
- Changed: when no language is set, every entry of `navigator.languages` is tried before English, not only the first.
- Fixed: a visitor writing into a conversation that already ended (a close the widget missed, such as a stale tab or an idle auto-close) no longer sees "Message failed to send". The platform starts a new conversation and answers with `newConversation: true`, its `conversationId` and a new `visitorToken`; the widget switches to it, saves the session and reconnects, so replies arrive without a reload. Needs the matching platform release; older platforms keep the previous behaviour.
- Docs: the README lists all six bundled languages and the plural behaviour.

## 1.8.0 (2026-12-08)

- Fixed: with no `apiUrl` the widget called `http://localhost:5080`, so a script tag without `data-api-url` broke on every customer site. The default is now `https://api.erghi.ai`; it is the local stack only when the page itself is on localhost (127.0.0.1, [::1] or *.localhost). The embed snippets in the READMEs still set `data-api-url`.
- New: the widget is ready for the satisfaction-survey link and shows it once the platform sends it. A link in a `system` message (normally sent just before `ConversationClosed`) is clickable and stays visible after the conversation-ended notice; a `surveyUrl` in the `ConversationClosed` event is also shown if the message did not arrive. Survey links are accepted only as `https://app.erghi.ai/csat/...`; any other host, `http`, or userinfo URL is dropped. Until the platform sends the link, visitors see no survey.
- Security: a URL is never made a link when it carries userinfo (`https://user@host/...`) or when its visible host differs from the host the browser would open (lookalike/IDN hosts); it stays plain text.
- New: links in bot and agent messages. A bare http or https URL becomes a link (`target="_blank"`, `rel="noopener noreferrer nofollow"`); `javascript:`, `data:`, markdown link syntax and HTML stay plain text.
- New: an agent's reply is labelled with the agent's display name when the message carries one (`senderName` or `agentName`), falling back to the assigned agent, then "Support Agent". `senderId` is never read, so the visitor surface may send it as null.
- Changed: the file picker offers only the types the platform accepts (JPEG, PNG, GIF, WebP, PDF, TXT). Before, it offered any image, and HEIC, BMP, TIFF or AVIF were refused by the server after upload.
- Accessibility: the message input has an accessible name; the thread is a live log; typing is announced; Escape closes the panel and returns focus to the launcher; the launcher has `aria-expanded`; on a phone Tab stays inside the open panel.
- Mobile: the input is 16px (no iOS zoom on focus) and buttons are at least 44px.
- Docs: the README examples use `widgetId` (they said `workspace`, which the typings do not require).

## 1.7.1 (2026-12-06)

- Fixed: a campaign message no longer appears under the default greeting; it replaces it, so the
  visitor is greeted once.
- Fixed: each line of a message takes its own text direction, so an English line inside an Arabic
  reply reads "Have a great day!" instead of "!Have a great day".
- Fixed: a visitor who sends text with a file now sees a "📎 file name" line under their text, both
  right away and after reloading the chat. A file sent alone shows that line instead of "[name]".

## 1.7.0 (2026-12-05)

- Added: Shopify product cards. A bot reply can carry `products`; the widget renders them as a
  scrollable card row (image, title, price in the widget locale and the card's currency, compare-at
  price, out-of-stock badge, View and Add to cart) from both the live `MessageReceived` payload and
  the message history. Add to cart posts to `/cart/add.js` and fires `cart:refresh` only on the
  store itself; elsewhere, on failure, and for multi-variant products ("Choose options") it opens
  the product page. Images only from `cdn.shopify.com` or the store's host, links https only,
  malformed cards dropped. Labels in EN/AR/ES/FR/DE/NL, mirrored in RTL. Additive: replies without
  `products` render as before.
- Fixed: the widget was invisible on pages whose CSS hides empty divs (Shopify's Dawn theme and
  every theme built on it ship `div:empty { display: none }`). The host element now sets
  `display: block !important` inline.
- Fixed: Add to cart also works when a card links to the store's `*.myshopify.com` domain while
  the visitor is on another of its domains (it matches `Shopify.shop`); before, it opened the
  product page instead.

## 1.6.2 (2026-11-27)

- Fixed: when an agent reopens a conversation the visitor saw end, the visitor's next message (or
  opening the widget, or reloading the page) carries on in that conversation instead of starting a
  new one and leaving the reopened one with no visitor. The widget keeps the ended conversation's
  id and visitor token for 7 days for this; while it is still closed, the next message starts a new
  conversation as before.

## 1.6.1 (2026-11-27)

- Fixed: a visitor whose chat was queued for or assigned to a person, or whose widget has AI turned
  off, no longer sees typing dots after each message and a false "We're having trouble getting a
  response" notice 30 seconds later. This also holds for a conversation restored after a page reload.
- Fixed: a deactivated or deleted widget no longer shows its launcher. Only a 404 from the widget
  config counts; a timeout, network error or 5xx still shows the widget with default settings.
- Fixed: business hours are shown. While the team is away, the header says so and a line under it
  gives the reopening time in the visitor's own time zone and language, then says the AI can still
  help (or, with AI off, that a message will be answered later). It switches back at the reopening
  time. Needs an Erghi platform release that sends `businessHours` in the public widget config;
  with an older one nothing changes.

## 1.6.0 (2026-11-24)

- Added: streaming replies. When a workspace's reply engine streams (a custom model with `stream`
  on, or a Live engine sending `ReplyDelta`), the widget shows the reply as it is written, in one
  bubble with a caret, and replaces it with the final message. Draft text is plain text (the final
  message renders links and markdown), is hidden from screen readers until it is final, and is
  dropped if the stream stops for 60 seconds. If the final message never arrived, the widget fetches
  it. Needs an Erghi platform release that sends `MessageDraft` events; with an older one nothing
  changes.

## 1.5.0 (2026-11-20)

- Added: a pre-chat form. When the workspace turns it on for a widget (`preChatFormEnabled` in the
  public config), the widget asks for an optional name and email before the first message; either
  can be required (`preChatNameRequired`, `preChatEmailRequired`), which hides the skip link. The
  values travel only with the request that creates the conversation and are never stored. The form
  is not shown to a visitor identified by the host page (identity token or hash) or when a saved
  conversation resumes. Shadow DOM, RTL, all six languages.

## 1.4.0 (2026-11-18)

- Changed: opening the chat no longer creates a conversation. The first message does, so visitors
  who only look leave nothing in the inbox. A saved conversation still resumes on open.
- The conversation now carries pageUrl and referrer (origin and path only, no query string or
  fragment, capped at 500 characters).
- A deactivated widget or a refused origin shows a clear notice and disables the composer instead of
  a generic connection error. A rate limit (429) on send or upload and a message over 4000
  characters now get their own text (all six languages).
- Retrying a failed message removes its "failed to send" notice.
- The ended-conversation notice now says that sending a message starts a new chat.

## 1.3.1 (2026-11-18)

- Fixed: a rejected attachment (for example an unsupported file type) no longer breaks the chat.
  The file is dropped, the visitor sees the server's reason, and the next message sends normally.
  Before, the same file was uploaded again with every later message and every send failed until
  the page was reloaded. Only a permanent refusal (bad request, too large, wrong type) drops the
  file; a rate limit, timeout or server error keeps it for Retry.
- A picked file now shows as a chip above the input with its name and a remove button. One file
  goes with each message; picking another replaces it.
- A message that fails to send is marked as unsent and has a Retry button.
- The chat no longer picks up the host page's inherited text styles (text-transform, letter-spacing,
  line-height, font settings), which could uppercase or space out all widget text and break
  connected Arabic script. Font, direction and size are still set by the widget.
- The "You're #N in the queue" line (and the "connecting" line) disappear once an agent joins.
- Arabic default greeting is now Modern Standard Arabic instead of Egyptian dialect.
- New strings (Retry, remove file, one file per message, attachment error) are translated in
  every bundled language. No API or configuration change.

## 1.3.0 (2026-11-17)

- Shows the workspace's campaigns (proactive messages set up under Campaigns in the Erghi
  dashboard). After the campaign's delay, on a page whose address matches, the message appears
  in the chat and in a small note beside the closed launcher, which the visitor can dismiss.
  Each campaign shows once per browser, only to visitors without an open conversation.
- Reading a campaign creates nothing. The visitor's first reply starts the conversation and
  links it to the campaign, so the dashboard can count the conversations each one started.
- Campaign messages carry no AI label and no rating buttons. Text only, never markup; page
  addresses are compared as plain text (a value starting with `/` against the path).
- Links in system messages (the satisfaction-survey link sent when a conversation closes, the
  welcome message) are now clickable and open in a new tab. Only `https://` URLs become links;
  AI and agent replies still never contain links.

## 1.2.1 (2026-11-13)

- AI and agent replies now render bold, italic, inline code, line breaks and simple lists
  instead of showing literal `**` and `*` markers. Built with DOM nodes only, so HTML in a
  reply stays plain text; works for right-to-left and mixed Arabic/English text.

## 1.2.0 (2026-11-06)

- Follows the workspace's new "Chat features" settings: the attach button is hidden when
  visitor attachments are off, and the thumbs under AI replies are hidden when reply ratings
  are off. Both default to on, so an older API changes nothing.
- On plans that don't remove branding (Free), the footer shows a "Powered by Erghi" link,
  localized in all six languages.

## 1.1.1 (2026-11-06)

- Security: the SignalR client now logs at Warning instead of its default Information level.
  At Information it printed the hub's WebSocket URL, including the visitor's conversation
  token, into the browser console of every site embedding the widget. Failed connections and
  reconnects are still logged.

## 1.1.0 (2026-11-05)

- `locale` option (`data-locale` on the script tag): the widget's language, e.g. your app's
  chosen language. It wins over the page's `lang` and the browser language, sets the widget's
  text and direction, and is the language the assistant replies in when it can't tell the
  visitor's language from the message.
- `npm run lint` works again (ESLint 9 flat config).

- Reply buttons: AI replies can carry up to four buttons (`reply`, `link`, `app`, `handoff`)
  when the workspace turns them on. New `onAction` config callback and cancelable
  `erghi:action` window event let the host app handle a tap, e.g. route an `app` deep link.
  Labels are rendered as text; script and plain-http URLs are never opened.
- `destroy({ clearSession: true })` also removes the stored conversation from the device and
  clears the secure context on the server, for sign-out on shared devices. `destroy()` now
  returns a promise; calling it without `await` works as before.
- The "microphone blocked" message now points to browser *or device* settings, since in an app
  the permission lives in the device's settings. The README lists what an app needs for voice.

- The typing indicator follows the server's reply turn: it stays on while the visitor sends
  several messages in a row and disappears with the single reply to all of them. Once the
  server reports it is generating, the widget waits up to 90 s (the server's budget) before
  showing the "trouble getting a response" notice, instead of 30 s from the last message.
- Voice, when the workspace turns it on: a microphone button sends voice notes (transcribed
  into the visitor's message), and a speaker button reads replies aloud with the device's own
  speech engine, in the reply's language. `recordAudio`, `speak` and `stopSpeaking` hooks let
  native apps use their own recorder and text-to-speech.
- Mobile webviews (Capacitor, in-app browsers): after the app returns from the background or
  the device comes back online, the widget reconnects and fetches replies it missed while
  suspended. The launcher and full-screen panel respect safe-area insets, and the panel sizes
  with `100dvh` so it follows the on-screen keyboard.

- An identity token the server rejects (e.g. expired before the visitor opened the chat)
  no longer blocks the chat: the conversation starts without it and the widget dispatches
  `erghi:identity-expired` so the host app can attach a fresh one with `setIdentityToken`.

- Signed-in users: `identityToken` config and `setIdentityToken()` give the conversation a
  verified identity; `setSecureContext()` / `clearSecureContext()` and a
  `secureContextProvider` pass values (such as the user's access token) that integration
  calls can use but the AI never sees, refreshed before they expire and when the server
  sends `ContextRequired` (also re-dispatched as the `erghi:context-required` window event).
- Use the workspace's branding: logo, theme (light/dark/auto), position, corner radius, and the
  secondary colour as an accent (focus rings, source links, typing dots, unread dot). Script-tag
  attributes still override, and `data-theme` is now read.
- Real dark theme, including `auto` following the visitor's system setting.
- Start-up requests give up after 3 s so a slow API can't keep the widget from appearing.
- Colours are accepted only as hex, so a bad value can't break or inject into the widget's CSS.

## 1.0.1

- Fix package description metadata (no functional changes).

## 1.0.0

- Initial release.
