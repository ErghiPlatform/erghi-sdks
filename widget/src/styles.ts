import { DARK_SURFACE, LIGHT_SURFACE } from './color';

export type WidgetPosition = 'bottom-left' | 'bottom-right';
export type WidgetTheme = 'light' | 'dark' | 'auto';

export interface WidgetLook {
  /** Normalized "#rrggbb"; carries white text (header, launcher, visitor bubbles, send). */
  primaryColor: string;
  /** Accent already made readable on each theme's surface (see color.readableAccent). */
  accentLight: string;
  accentDark: string;
  position: WidgetPosition;
  /** Workspace corner radius, already clamped to 0-50. */
  cornerRadius: number;
}

/** Corner radii derived from the one workspace setting, so 0 is square and 50 fully round. */
export function radii(cornerRadius: number): { panel: number; message: number; control: string; launcher: string } {
  const r = Math.min(50, Math.max(0, Math.round(cornerRadius)));
  return {
    panel: Math.min(r, 28),
    message: Math.min(r + 2, 18),
    control: r >= 12 ? '999px' : `${r}px`,
    launcher: r >= 16 ? '50%' : `${Math.max(r * 1.75, 4)}px`,
  };
}

// Light is the default palette; dark overrides it on [data-theme="dark"], and on
// [data-theme="auto"] when the visitor's system asks for dark.
const DARK_PALETTE = `
      --cf-surface: ${DARK_SURFACE};
      --cf-canvas: #15171c;
      --cf-raised: #262a33;
      --cf-border: #2f3440;
      --cf-text: #e8eaef;
      --cf-text-muted: #9aa1ad;
      --cf-text-faint: #7d8491;
      --cf-hover: #2f3440;
      --cf-accent: var(--cf-accent-dark);
      --cf-danger: #f87171;
      color-scheme: dark;`;

/** Injected into Shadow DOM — isolated from host page CSS */
export function buildStyles(look: WidgetLook): string {
  // Bubble/panel anchoring is a physical placement choice (viewport corner), independent
  // of text direction. Everything inside the panel uses logical properties so the
  // layout mirrors automatically when the root carries dir="rtl".
  const { primaryColor, accentLight, accentDark, position } = look;
  const r = radii(look.cornerRadius);
  // env(safe-area-inset-*) keeps the launcher and the full-screen panel clear of the notch and
  // home indicator in iOS webviews (Capacitor sets viewport-fit=cover); it is 0 elsewhere.
  const anchor = position === 'bottom-right'
    ? 'right: calc(20px + env(safe-area-inset-right, 0px));'
    : 'left: calc(20px + env(safe-area-inset-left, 0px));';
  return `
    /* The host element sits in the customer's page: reset every inherited property (text-transform,
       letter-spacing, line-height, font...) so their body CSS cannot restyle the widget. The font,
       size, colour and direction are then set explicitly on .root below. */
    :host { all: initial; }
    :host, * { box-sizing: border-box; }
    .root {
      --cf-primary: ${primaryColor};
      --cf-accent-light: ${accentLight};
      --cf-accent-dark: ${accentDark};
      --cf-surface: ${LIGHT_SURFACE};
      --cf-canvas: #f8f9fb;
      --cf-raised: #f1f3f6;
      --cf-border: #e8eaef;
      --cf-text: #1a1d29;
      --cf-text-muted: #6b7280;
      --cf-text-faint: #9095a1;
      --cf-hover: #e8eaef;
      --cf-accent: var(--cf-accent-light);
      --cf-danger: #b91c1c;
      --cf-r-panel: ${r.panel}px;
      --cf-r-msg: ${r.message}px;
      --cf-r-control: ${r.control};
      --cf-r-launcher: ${r.launcher};
      color-scheme: light;
      position: fixed;
      ${anchor}
      bottom: calc(20px + env(safe-area-inset-bottom, 0px));
      z-index: 2147483646;
      font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      font-weight: 400;
      line-height: 1.5;
      letter-spacing: normal;
      text-transform: none;
      text-align: start;
      white-space: normal;
      color: var(--cf-text);
      -webkit-font-smoothing: antialiased;
    }
    .root[data-theme="dark"] {${DARK_PALETTE}
    }
    @media (prefers-color-scheme: dark) {
      .root[data-theme="auto"] {${DARK_PALETTE}
      }
    }
    .root[dir="ltr"] { direction: ltr; }
    .root[dir="rtl"] {
      direction: rtl;
      font-family: Inter, -apple-system, 'Segoe UI', Tahoma, Roboto, sans-serif;
    }
    .root :focus-visible {
      outline: 2px solid var(--cf-accent);
      outline-offset: 2px;
    }
    .panel {
      display: none;
      flex-direction: column;
      width: 380px;
      height: min(560px, calc(100vh - 100px));
      height: min(560px, calc(100dvh - 100px));
      max-height: calc(100vh - 100px);
      max-height: calc(100dvh - 100px);
      background: var(--cf-surface);
      border-radius: var(--cf-r-panel);
      box-shadow: 0 12px 40px rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.06);
      overflow: hidden;
      margin-bottom: 12px;
      animation: cf-slide-up .25s ease-out;
    }
    .panel.open { display: flex; }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 16px;
      background: var(--cf-primary);
      color: #fff;
      flex-shrink: 0;
    }
    .header-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .header-logo {
      width: 32px;
      height: 32px;
      object-fit: contain;
      flex-shrink: 0;
      border-radius: 6px;
    }
    .header-text { min-width: 0; }
    .header-title {
      font-weight: 600;
      font-size: 15px;
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .header-sub { font-size: 12px; opacity: .9; margin: 2px 0 0; }
    .away-notice {
      margin: 0;
      padding: 8px 16px;
      font-size: 12px;
      line-height: 1.4;
      color: var(--cf-text-muted);
      background: var(--cf-raised);
      border-bottom: 1px solid var(--cf-border);
    }
    .away-notice[hidden] { display: none; }
    .icon-btn {
      background: rgba(255,255,255,.15);
      border: none;
      color: #fff;
      width: 32px;
      height: 32px;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      line-height: 1;
      flex-shrink: 0;
    }
    .icon-btn:hover { background: rgba(255,255,255,.25); }
    .icon-btn:focus-visible { outline-color: #fff; }
    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      background: var(--cf-canvas);
      scroll-behavior: smooth;
    }
    .msg {
      max-width: 85%;
      padding: 10px 14px;
      border-radius: var(--cf-r-msg);
      word-wrap: break-word;
      white-space: pre-wrap;
    }
    .msg.visitor {
      align-self: flex-end;
      background: var(--cf-primary);
      color: #fff;
      border-end-end-radius: 4px;
    }
    .msg.bot, .msg.agent {
      align-self: flex-start;
      background: var(--cf-surface);
      color: var(--cf-text);
      border: 1px solid var(--cf-border);
      border-end-start-radius: 4px;
    }
    /* A reply still being written: plain text with a blinking caret. */
    .msg.draft .msg-text { white-space: pre-wrap; }
    .msg.draft .msg-text::after {
      content: '';
      display: inline-block;
      width: 2px;
      height: 1em;
      margin-inline-start: 2px;
      vertical-align: text-bottom;
      background: currentColor;
      animation: cf-caret 1s steps(1) infinite;
    }
    .msg.system {
      align-self: center;
      background: transparent;
      color: var(--cf-text-muted);
      font-size: 12px;
      padding: 4px 8px;
      max-width: 100%;
      text-align: center;
    }
    .msg.system a,
    .msg.bot a,
    .msg.agent a {
      color: inherit;
      text-decoration: underline;
      overflow-wrap: anywhere;
    }
    .msg-label {
      font-size: 11px;
      font-weight: 600;
      opacity: 0.7;
      margin-bottom: 4px;
    }
    .msg-text { white-space: pre-wrap; }
    /* Each line takes its own direction from its first letter, so an English line inside an
       Arabic reply reads "Have a great day!", not "!Have a great day". */
    .msg-text, .msg-text > div, .msg-text li { unicode-bidi: plaintext; }
    .msg-text ul, .msg-text ol { margin: 4px 0; padding-inline-start: 22px; white-space: normal; }
    .msg-text li { margin: 2px 0; }
    .msg-text .md-gap { height: .5em; }
    .msg-text code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .92em; background: rgba(127,127,127,.18); padding: 1px 4px; border-radius: 4px; }
    .msg-sources {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--cf-border);
    }
    .msg-source-chip {
      font-size: 11px;
      line-height: 1.3;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--cf-accent);
      background: transparent;
      color: var(--cf-accent);
      text-decoration: underline;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .msg-source-chip:hover { background: var(--cf-raised); }
    .msg-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .msg-action-btn {
      font: inherit;
      font-size: 13px;
      line-height: 1.3;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--cf-accent);
      background: transparent;
      color: var(--cf-accent);
      cursor: pointer;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .msg-action-btn[data-kind="link"]::after,
    .msg-action-btn[data-kind="app"]::after { content: " \\2197"; }
    .msg-action-btn:hover:not(:disabled) { background: var(--cf-raised); }
    .msg-action-btn:focus-visible { outline: 2px solid var(--cf-accent); outline-offset: 2px; }
    .msg-action-btn:disabled { cursor: default; opacity: 0.5; }
    .msg-action-btn.chosen { opacity: 1; background: var(--cf-raised); font-weight: 600; }
    .msg-products {
      display: flex;
      gap: 8px;
      margin-top: 8px;
      overflow-x: auto;
      padding-bottom: 4px;
      scroll-snap-type: x proximity;
      overscroll-behavior-x: contain;
    }
    .msg-products:focus-visible { outline: 2px solid var(--cf-accent); outline-offset: 2px; }
    .product-card {
      flex: 0 0 150px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border: 1px solid var(--cf-border);
      border-radius: 12px;
      background: var(--cf-surface);
      color: var(--cf-text);
      scroll-snap-align: start;
    }
    .product-img {
      width: 100%;
      aspect-ratio: 1 / 1;
      object-fit: cover;
      border-radius: 8px;
      background: var(--cf-raised);
    }
    .product-title {
      font-size: 13px;
      line-height: 1.3;
      font-weight: 600;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    .product-prices { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 6px; font-size: 13px; }
    .product-price { font-weight: 600; }
    .product-compare { color: var(--cf-text-muted); font-size: 12px; text-decoration: line-through; }
    .product-badge {
      align-self: flex-start;
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--cf-raised);
      color: var(--cf-text-muted);
    }
    .product-buttons { display: flex; flex-direction: column; gap: 6px; margin-block-start: auto; }
    .product-btn {
      font: inherit;
      font-size: 12px;
      line-height: 1.3;
      padding: 6px 8px;
      text-align: center;
      text-decoration: none;
      border-radius: 8px;
      border: 1px solid var(--cf-accent);
      background: transparent;
      color: var(--cf-accent);
      cursor: pointer;
    }
    .product-btn.primary { background: var(--cf-accent); color: var(--cf-surface); }
    .product-btn:hover:not(:disabled) { filter: brightness(0.95); }
    .product-btn:focus-visible { outline: 2px solid var(--cf-accent); outline-offset: 2px; }
    .product-btn:disabled { cursor: default; opacity: 0.5; }
    .product-btn[data-state="added"] { background: var(--cf-raised); color: var(--cf-text); border-color: var(--cf-border); }
    .msg-feedback {
      display: flex;
      gap: 4px;
      margin-top: 6px;
    }
    .msg-feedback-btn {
      border: none;
      background: transparent;
      cursor: pointer;
      font-size: 13px;
      line-height: 1;
      padding: 3px 5px;
      border-radius: 6px;
      opacity: 0.5;
      transition: opacity 0.15s, background 0.15s;
    }
    .msg-feedback-btn:hover:not(:disabled) {
      opacity: 1;
      background: var(--cf-raised);
    }
    .msg-feedback-btn.active {
      opacity: 1;
      background: var(--cf-raised);
    }
    .msg-feedback-btn:disabled {
      cursor: default;
    }
    .msg-feedback-btn:disabled:not(.active) {
      opacity: 0.25;
    }
    .typing {
      align-self: flex-start;
      display: none;
      gap: 4px;
      padding: 12px 16px;
      background: var(--cf-surface);
      border: 1px solid var(--cf-border);
      border-radius: var(--cf-r-msg);
      border-end-start-radius: 4px;
    }
    .typing.visible { display: flex; }
    .typing span {
      width: 7px; height: 7px;
      background: var(--cf-accent);
      border-radius: 50%;
      animation: cf-bounce 1.2s infinite ease-in-out;
    }
    .typing span:nth-child(2) { animation-delay: .15s; }
    .typing span:nth-child(3) { animation-delay: .3s; }
    .composer {
      display: flex;
      gap: 8px;
      padding: 12px 14px;
      border-top: 1px solid var(--cf-border);
      background: var(--cf-surface);
      flex-shrink: 0;
      align-items: center;
    }
    /* Pre-chat form: takes the composer's place until the visitor answers or skips it. */
    .prechat {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 12px 14px;
      border-top: 1px solid var(--cf-border);
      background: var(--cf-surface);
      flex-shrink: 0;
    }
    .prechat[hidden] { display: none; }
    .root.prechat-open .composer,
    .root.prechat-open .file-chip-row { display: none; }
    .prechat-intro { margin: 0 0 4px; font-size: 13px; color: var(--cf-text-muted); line-height: 1.4; }
    .prechat-label { font-size: 12px; font-weight: 600; color: var(--cf-text); }
    .prechat-optional { font-weight: 400; color: var(--cf-text-muted); }
    .prechat input {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid var(--cf-border);
      border-radius: var(--cf-r-control);
      padding: 9px 14px;
      font-size: 14px;
      font-family: inherit;
      background: var(--cf-canvas);
      color: var(--cf-text);
      outline: none;
    }
    .prechat input::placeholder { color: var(--cf-text-faint); }
    .prechat input:focus {
      border-color: var(--cf-accent);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--cf-accent) 20%, transparent);
    }
    .prechat input[aria-invalid="true"] { border-color: var(--cf-danger); }
    .prechat-error { margin: 0; font-size: 12px; color: var(--cf-danger); }
    .prechat-error[hidden] { display: none; }
    .prechat-actions { display: flex; gap: 8px; margin-top: 6px; align-items: center; }
    .prechat-submit {
      flex: 1;
      min-height: 40px;
      border: none;
      border-radius: var(--cf-r-control);
      background: var(--cf-primary);
      color: #fff;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .prechat-skip {
      min-height: 40px;
      padding: 0 14px;
      background: none;
      border: 1px solid var(--cf-border);
      border-radius: var(--cf-r-control);
      color: var(--cf-text-muted);
      font: inherit;
      font-size: 14px;
      cursor: pointer;
    }
    .prechat-skip:hover { background: var(--cf-hover); color: var(--cf-text); }
    .prechat-skip[hidden] { display: none; }
    .file-chip-row {
      padding: 8px 14px 0;
      background: var(--cf-surface);
      flex-shrink: 0;
    }
    .file-chip-row[hidden] { display: none; }
    .file-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 4px;
      padding-inline-start: 10px;
      background: var(--cf-raised);
      border: 1px solid var(--cf-border);
      border-radius: var(--cf-r-control);
      font-size: 13px;
    }
    .file-chip-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .file-chip-remove {
      background: none; border: none; cursor: pointer; color: var(--cf-text-muted);
      font-size: 18px; line-height: 1; width: 22px; height: 22px; border-radius: 50%;
      flex-shrink: 0; padding: 0;
    }
    .file-chip-remove:hover { background: var(--cf-hover); color: var(--cf-text); }
    .msg.failed { opacity: .75; }
    .msg-retry-btn {
      display: block; margin-block-start: 6px; padding: 3px 10px; cursor: pointer;
      background: transparent; color: inherit; font: inherit; font-size: 12px; font-weight: 600;
      border: 1px solid currentColor; border-radius: var(--cf-r-control);
    }
    .msg-retry-btn:hover { background: rgba(255,255,255,.18); }
    .attach-btn {
      background: none; border: none; cursor: pointer; font-size: 1.1rem;
      padding: 4px 6px; border-radius: 6px; opacity: 0.75; flex-shrink: 0;
    }
    .attach-btn:hover { opacity: 1; background: var(--cf-raised); }
    .composer input[type="text"] {
      flex: 1;
      min-width: 0;
      border: 1px solid var(--cf-border);
      border-radius: var(--cf-r-control);
      padding: 10px 16px;
      font-size: 14px;
      outline: none;
      font-family: inherit;
      background: var(--cf-canvas);
      color: var(--cf-text);
    }
    .composer input[type="text"]::placeholder { color: var(--cf-text-faint); }
    .composer input:focus {
      border-color: var(--cf-accent);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--cf-accent) 20%, transparent);
    }
    .send-btn {
      width: 40px; height: 40px;
      border: none;
      border-radius: var(--cf-r-control);
      background: var(--cf-primary);
      color: #fff;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .send-btn:disabled { opacity: .45; cursor: not-allowed; }
    .root[dir="rtl"] .send-btn svg { transform: scaleX(-1); }
    .mic-btn, .voice-cancel-btn {
      width: 40px; height: 40px;
      border: 1px solid var(--cf-border);
      border-radius: var(--cf-r-control);
      background: var(--cf-canvas);
      color: var(--cf-text);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 20px;
      line-height: 1;
    }
    .mic-btn[hidden], .voice-cancel-btn[hidden], .attach-btn[hidden] { display: none; }
    .mic-btn:hover, .voice-cancel-btn:hover { background: var(--cf-raised); }
    .mic-btn svg { width: 18px; height: 18px; fill: currentColor; }
    .mic-btn.recording {
      background: #dc2626;
      border-color: #dc2626;
      color: #fff;
      animation: cf-recording 1.4s ease-in-out infinite;
    }
    @keyframes cf-recording {
      0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, .45); }
      50% { box-shadow: 0 0 0 6px rgba(220, 38, 38, 0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .mic-btn.recording { animation: none; }
    }
    .composer input:disabled { opacity: .7; cursor: default; }
    .msg-voice-badge {
      display: inline-flex;
      vertical-align: middle;
      margin-inline-end: 6px;
      opacity: .8;
    }
    .msg-voice-badge svg { width: 12px; height: 12px; fill: currentColor; }
    .msg.sending .msg-text { opacity: .7; }
    .msg.pending .msg-text { opacity: .7; font-style: italic; }
    .msg-speak {
      display: none;
      border: none;
      background: transparent;
      color: inherit;
      cursor: pointer;
      padding: 3px 5px;
      margin-top: 4px;
      border-radius: 6px;
      opacity: .55;
      line-height: 0;
    }
    .root.voice-out .msg-speak { display: inline-flex; }
    .msg-speak svg { width: 16px; height: 16px; fill: currentColor; }
    .msg-speak:hover, .msg-speak.speaking { opacity: 1; background: var(--cf-raised); }
    .msg-speak.speaking { color: var(--cf-accent); }
    .root[dir="rtl"] .msg-speak svg { transform: scaleX(-1); }
    .footer {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 6px;
      padding: 6px 14px 10px;
      background: var(--cf-surface);
      flex-shrink: 0;
      font-size: 11px;
    }
    .footer a {
      color: var(--cf-text-faint);
      text-decoration: none;
    }
    .footer a:hover { color: var(--cf-accent); text-decoration: underline; }
    .footer-sep { color: var(--cf-border); }
    .footer a.powered-by strong { font-weight: 600; }
    .root.no-attach .attach-btn { display: none; }
    .root.no-rating .msg-feedback { display: none; }
    .bubble {
      position: relative;
      width: 56px; height: 56px;
      border-radius: var(--cf-r-launcher);
      background: var(--cf-primary);
      color: #fff;
      border: none;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(0,0,0,.2);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform .2s, box-shadow .2s;
    }
    .bubble:hover { transform: scale(1.06); box-shadow: 0 6px 20px rgba(0,0,0,.25); }
    /* A campaign's message beside the closed launcher. Out of the flow so the launcher keeps its place. */
    .teaser {
      position: absolute;
      bottom: 68px;
      ${position === 'bottom-right' ? 'right: 0;' : 'left: 0;'}
      display: flex;
      align-items: flex-start;
      gap: 4px;
      width: max-content;
      max-width: min(280px, calc(100vw - 40px));
      padding: 10px 6px 10px 14px;
      background: var(--cf-surface);
      color: var(--cf-text);
      border-radius: var(--cf-r-msg);
      box-shadow: 0 6px 24px rgba(0,0,0,.16), 0 0 0 1px rgba(0,0,0,.06);
    }
    .teaser[hidden] { display: none; }
    .root[dir="rtl"] .teaser { padding: 10px 14px 10px 6px; }
    .teaser-text {
      border: none;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
      padding: 0;
      display: -webkit-box;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    .teaser-close {
      border: none;
      background: transparent;
      color: var(--cf-text-muted);
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      padding: 0 4px;
      border-radius: 6px;
    }
    .teaser-close:hover { background: var(--cf-raised); color: var(--cf-text); }
    .panel.open ~ .teaser { display: none; }
    .bubble svg { width: 26px; height: 26px; fill: currentColor; }
    .bubble.hidden { display: none; }
    .bubble.has-unread { animation: cf-pulse 1.5s ease-in-out infinite; }
    .bubble.has-unread::after {
      content: '';
      position: absolute;
      top: 2px;
      inset-inline-end: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--cf-accent);
      box-shadow: 0 0 0 3px var(--cf-surface);
    }
    @keyframes cf-pulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.05); }
    }
    @keyframes cf-slide-up {
      from { opacity: 0; transform: translateY(12px) scale(.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes cf-caret {
      50% { opacity: 0; }
    }
    @keyframes cf-bounce {
      0%, 60%, 100% { transform: translateY(0); }
      30% { transform: translateY(-5px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .panel, .bubble, .bubble.has-unread, .typing span, .msg.draft .msg-text::after { animation: none; transition: none; }
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
      border: 0;
    }
    @media (max-width: 480px) {
      /* 16px stops iOS Safari zooming the page when the input is focused; 44px is the minimum
         comfortable touch target. */
      .composer input[type="text"] { font-size: 16px; min-height: 44px; }
      .icon-btn, .attach-btn, .mic-btn, .voice-cancel-btn, .send-btn, .file-chip-remove,
      .teaser-close, .msg-action-btn {
        min-width: 44px;
        min-height: 44px;
      }
      .teaser-text { min-height: 44px; }
      .prechat input { font-size: 16px; min-height: 44px; }
      /* Only the launcher's corner: a full-width root would block taps across the page's bottom
         edge while the chat is closed. The open panel covers the screen on its own (fixed). */
      .root {
        ${position === 'bottom-right' ? 'right: 0;' : 'left: 0;'}
        bottom: 0;
      }
      .panel.open {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        max-height: 100%;
        margin: 0;
        border-radius: 0;
        padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
          env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
      }
      .bubble { margin: 16px; margin-bottom: calc(16px + env(safe-area-inset-bottom, 0px)); ${position === 'bottom-right' ? 'margin-left: auto;' : 'margin-right: auto;'} }
      .teaser { bottom: calc(84px + env(safe-area-inset-bottom, 0px)); ${position === 'bottom-right' ? 'right: 16px;' : 'left: 16px;'} max-width: calc(100vw - 32px); }
      .bubble.hidden { display: none; }
    }
  `;
}

export const ICON_CHAT = `<svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>`;
export const ICON_SEND = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>`;
export const ICON_MIC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>`;
export const ICON_SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>`;
