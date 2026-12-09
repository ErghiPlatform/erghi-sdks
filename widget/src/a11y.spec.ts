import ErghiWidget from './index';
import { buildStyles } from './styles';

jest.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: jest.fn().mockImplementation(() => ({
    withUrl: jest.fn().mockReturnThis(),
    withAutomaticReconnect: jest.fn().mockReturnThis(),
    configureLogging: jest.fn().mockReturnThis(),
    build: jest.fn().mockReturnValue({
      start: jest.fn().mockResolvedValue(undefined),
      stop: jest.fn().mockResolvedValue(undefined),
      on: jest.fn(),
      off: jest.fn(),
      invoke: jest.fn().mockResolvedValue(undefined),
      onclose: jest.fn(),
      onreconnecting: jest.fn(),
      onreconnected: jest.fn(),
      state: 'Connected',
    }),
  })),
  HubConnectionState: { Connected: 'Connected', Disconnected: 'Disconnected' },
  HttpTransportType: { WebSockets: 1, ServerSentEvents: 2, LongPolling: 4 },
  LogLevel: { Information: 1, Warning: 3 },
}));

const flush = () => new Promise(resolve => setTimeout(resolve, 10));

async function mount() {
  document.body.innerHTML = '';
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })) as unknown as typeof fetch;
  const widget = new ErghiWidget({ widgetId: 'w-1', apiUrl: 'https://api.test.com' });
  await flush();
  const shadow = document.getElementById('erghi-widget-root')!.shadowRoot!;
  return { widget, shadow };
}

describe('widget accessibility', () => {
  it('labels the message input and exposes the thread as a live log', async () => {
    const { shadow } = await mount();
    expect(shadow.getElementById('cf-input')?.getAttribute('aria-label')).toBeTruthy();
    const log = shadow.getElementById('cf-messages')!;
    expect(log.getAttribute('role')).toBe('log');
    expect(log.getAttribute('aria-live')).toBe('polite');
    expect(shadow.getElementById('cf-live')?.getAttribute('role')).toBe('status');
  });

  it('announces typing through the live region', async () => {
    const { widget, shadow } = await mount();
    (widget as unknown as { setTyping(on: boolean): void }).setTyping(true);
    expect(shadow.getElementById('cf-live')?.textContent).toBe('Support is typing');
    (widget as unknown as { setTyping(on: boolean): void }).setTyping(false);
    expect(shadow.getElementById('cf-live')?.textContent).toBe('');
  });

  it('keeps aria-expanded on the launcher in step with the panel', async () => {
    const { widget, shadow } = await mount();
    const bubble = shadow.getElementById('cf-bubble')!;
    expect(bubble.getAttribute('aria-expanded')).toBe('false');
    widget.open();
    expect(bubble.getAttribute('aria-expanded')).toBe('true');
    widget.close();
    expect(bubble.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on Escape', async () => {
    const { widget, shadow } = await mount();
    widget.open();
    const panel = shadow.getElementById('cf-panel')!;
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.classList.contains('open')).toBe(false);
    expect(shadow.getElementById('cf-bubble')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('wraps Tab inside the panel on a phone', async () => {
    const { widget, shadow } = await mount();
    window.matchMedia = ((q: string) => ({ matches: q.includes('480'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    widget.open();
    expect(shadow.getElementById('cf-panel')?.getAttribute('aria-modal')).toBe('true');
    const send = shadow.getElementById('cf-send') as HTMLElement;
    // jsdom has no layout, so give every control a client rect for the focusable filter.
    shadow.querySelectorAll('button, input').forEach(el => {
      (el as HTMLElement).getClientRects = () => [{}] as unknown as DOMRectList;
    });
    const focusable = Array.from(shadow.getElementById('cf-panel')!.querySelectorAll<HTMLElement>('button, input'))
      .filter(el => !el.hidden && !el.closest('[hidden]') && (el as HTMLInputElement).type !== 'hidden');
    const last = focusable[focusable.length - 1];
    const first = focusable[0];
    last.focus();
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    shadow.getElementById('cf-panel')!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(shadow.activeElement).toBe(first);
    expect(send).toBeTruthy();
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
  });
});

describe('mobile touch and input sizing', () => {
  const css = buildStyles({
    primaryColor: '#3b82f6', accentLight: '#3b82f6', accentDark: '#3b82f6', position: 'bottom-right', cornerRadius: 16,
  });
  const mobile = css.slice(css.indexOf('@media (max-width: 480px)'));

  it('uses a 16px input so iOS does not zoom', () => {
    expect(mobile).toMatch(/\.composer input\[type="text"\] \{ font-size: 16px;/);
  });

  it('gives buttons a 44px minimum touch target', () => {
    expect(mobile).toMatch(/\.send-btn[^{]*\{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  });
});

describe('survey link on close', () => {
  it('shows the survey link carried by ConversationClosed, once', async () => {
    const { widget, shadow } = await mount();
    const w = widget as unknown as { handleSessionEnded(url?: string): void };
    w.handleSessionEnded('https://app.erghi.ai/csat/abc');
    const text = shadow.getElementById('cf-messages')!.textContent ?? '';
    expect(text).toContain('https://app.erghi.ai/csat/abc');
    expect(shadow.querySelector('#cf-messages a')?.getAttribute('href')).toBe('https://app.erghi.ai/csat/abc');
    w.handleSessionEnded('https://app.erghi.ai/csat/abc');
    expect((shadow.getElementById('cf-messages')!.textContent ?? '').split('csat/abc').length - 1).toBe(1);
  });

  it('shows a survey link sent as a system message before the close, and keeps it after', async () => {
    const { widget, shadow } = await mount();
    const w = widget as unknown as {
      handleInboundMessage(m: { id: string; content: string; sender: string }): void;
      handleSessionEnded(url?: string): void;
    };
    w.handleInboundMessage({ id: 'sys-1', sender: 'system', content: 'How did we do? https://app.erghi.ai/csat/tok-1' });
    w.handleSessionEnded();
    const links = shadow.querySelectorAll('#cf-messages a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://app.erghi.ai/csat/tok-1');
    expect(shadow.getElementById('cf-messages')!.textContent).toContain('This conversation has ended');
  });

  it('keeps only app.erghi.ai /csat/ https survey URLs from the event', () => {
    const { httpsUrl } = jest.requireActual('./realtime');
    expect(httpsUrl('https://app.erghi.ai/csat/x')).toBe('https://app.erghi.ai/csat/x');
    expect(httpsUrl('http://app.erghi.ai/csat/x')).toBeUndefined();
    expect(httpsUrl('https://evil.test/csat/x')).toBeUndefined();
    expect(httpsUrl('https://app.erghi.ai@evil.test/csat/x')).toBeUndefined();
    expect(httpsUrl('https://app.erghi.ai.evil.test/csat/x')).toBeUndefined();
    expect(httpsUrl('https://app.erghi.ai/login')).toBeUndefined();
    expect(httpsUrl('javascript:alert(1)')).toBeUndefined();
    expect(httpsUrl(7)).toBeUndefined();
  });
});
