/**
 * Minimal, safe markdown for chat replies. Builds DOM nodes only (createElement/textContent):
 * no innerHTML, no images, no HTML passthrough. Bare http(s) URLs become links (see linkUrl);
 * nothing else does, so javascript:, data: and markdown [text](url) syntax stay plain text. Supported: **bold**, *italic*,
 * _italic_, `code`, line breaks and simple "-", "*", "1." lists. Unclosed markers never
 * leave a dangling "**" on screen.
 */

const isSpace = (c: string | undefined): boolean => c === undefined || /\s/.test(c);
const isWord = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);

function el(doc: Document, tag: string, parent: Node): HTMLElement {
  const e = doc.createElement(tag);
  parent.appendChild(e);
  return e;
}

/** Finds a closing marker whose preceding char is not whitespace. */
function findClose(s: string, marker: string, from: number): number {
  let i = from;
  while ((i = s.indexOf(marker, i)) !== -1) {
    if (!isSpace(s[i - 1]) && i > from) return i;
    i += marker.length;
  }
  return -1;
}

const BARE_URL = /^https?:\/\/[^\s<>"'`]+/i;
const URL_TRAIL = /[.,;:!?)\]}»”’،؛؟]+$/u;

/**
 * Phishing guard shared by every linkified URL. The visible text must be what the link opens:
 * a URL with userinfo ("https://app.erghi.ai@evil.test/x" opens evil.test), or whose visible
 * host differs from the host the browser will use (IDN/punycode lookalikes), stays plain text.
 */
export function safeLinkHref(text: string, protocols: string[]): string | null {
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return null;
  }
  if (!protocols.includes(u.protocol) || !u.hostname) return null;
  if (u.username || u.password) return null;
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(text)?.[1] ?? '';
  if (authority.includes('@')) return null;
  const visibleHost = authority.replace(/:\d*$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (visibleHost.replace(/\.$/, '') !== u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')) return null;
  return u.href;
}

/** A bare http or https URL starting at s[i], or null. Anything else (javascript:, data:, a
 * relative path) is never linked. */
function linkUrl(s: string, i: number): { text: string; href: string } | null {
  if (isWord(s[i - 1])) return null;
  const m = BARE_URL.exec(s.slice(i));
  if (!m) return null;
  const text = m[0].replace(URL_TRAIL, '');
  const href = safeLinkHref(text, ['http:', 'https:']);
  return href ? { text, href } : null;
}

function renderInline(doc: Document, s: string, parent: Node): void {
  let buf = '';
  const flush = (): void => {
    if (buf) parent.appendChild(doc.createTextNode(buf));
    buf = '';
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '`') {
      const end = s.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        el(doc, 'code', parent).textContent = s.slice(i + 1, end);
        i = end + 1;
        continue;
      }
    } else if (c === 'h' || c === 'H') {
      const link = linkUrl(s, i);
      if (link) {
        flush();
        const a = el(doc, 'a', parent) as HTMLAnchorElement;
        a.href = link.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer nofollow';
        a.textContent = link.text;
        i += link.text.length;
        continue;
      }
    } else if (c === '*' && s[i + 1] === '*') {
      if (!isSpace(s[i + 2]) && s[i + 2] !== '*') {
        const end = findClose(s, '**', i + 2);
        if (end !== -1) {
          flush();
          renderInline(doc, s.slice(i + 2, end), el(doc, 'strong', parent));
          i = end + 2;
          continue;
        }
      }
      // Unclosed/empty bold marker: drop it rather than show a stray "**".
      i += 2;
      continue;
    } else if (c === '*' || c === '_') {
      const okOpen = !isSpace(s[i + 1]) && s[i + 1] !== c && (c === '*' || !isWord(s[i - 1]));
      if (okOpen) {
        let end = findClose(s, c, i + 1);
        while (end !== -1 && c === '_' && isWord(s[end + 1])) end = findClose(s, c, end + 1);
        if (end !== -1) {
          flush();
          renderInline(doc, s.slice(i + 1, end), el(doc, 'em', parent));
          i = end + 1;
          continue;
        }
      }
    }
    buf += c;
    i++;
  }
  flush();
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const ORDERED = /^\s*\d+[.)]\s+(.*)$/;

/** Replaces the children of `target` with the rendered markdown of `text`. */
export function renderMarkdown(doc: Document, target: HTMLElement, text: string): void {
  target.textContent = '';
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let list: HTMLElement | null = null;
  let listKind = '';
  for (const line of lines) {
    const b = BULLET.exec(line);
    const o = b ? null : ORDERED.exec(line);
    const m = b ?? o;
    if (m) {
      const kind = b ? 'ul' : 'ol';
      if (!list || listKind !== kind) {
        list = el(doc, kind, target);
        listKind = kind;
      }
      renderInline(doc, m[1], el(doc, 'li', list));
      continue;
    }
    list = null;
    const row = el(doc, 'div', target);
    if (line.trim() === '') row.className = 'md-gap';
    else renderInline(doc, line, row);
  }
}

const HTTPS_URL = /https:\/\/[^\s<>"'`]+/g;
const TRAILING_PUNCT = /[.,;:!?)\]}»”’،؛؟]+$/u;

/**
 * Plain text with https links made clickable, for server-authored system messages only (the
 * satisfaction-survey link, a welcome message). Bot and agent text is linked by renderMarkdown.
 * Builds DOM nodes only; anything that does not parse as an https URL stays text.
 */
export function renderLinkedText(doc: Document, target: HTMLElement, text: string): void {
  target.textContent = '';
  let last = 0;
  for (const match of text.matchAll(HTTPS_URL)) {
    const start = match.index ?? 0;
    const url = match[0].replace(TRAILING_PUNCT, '');
    const href = safeLinkHref(url, ['https:']);
    if (!href) continue;
    if (start > last) target.appendChild(doc.createTextNode(text.slice(last, start)));
    const a = doc.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = url;
    target.appendChild(a);
    last = start + url.length;
  }
  if (last < text.length) target.appendChild(doc.createTextNode(text.slice(last)));
}
