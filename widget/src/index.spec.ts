import ErghiWidget, { escapeHtml, normalizeLocale } from './index';
import { ConversationRealtimeClient, RealtimeHandlers } from './realtime';

const getShadowRoot = () => document.getElementById('erghi-widget-root')?.shadowRoot;

// Mock SignalR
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
      serverTimeoutInMilliseconds: 30000,
      keepAliveIntervalInMilliseconds: 15000,
    }),
  })),
  HubConnectionState: {
    Connected: 'Connected',
    Connecting: 'Connecting',
    Disconnected: 'Disconnected',
    Disconnecting: 'Disconnecting',
    Reconnecting: 'Reconnecting',
  },
  HttpTransportType: {
    WebSockets: 1,
    ServerSentEvents: 2,
    LongPolling: 4,
  },
  LogLevel: {
    Information: 1,
    Warning: 3,
  },
}));

// Mock fetch
global.fetch = jest.fn();

describe('ErghiWidget', () => {
  let widget: ErghiWidget;
  const mockConfig = {
    widgetId: 'test-widget-uuid',
    workspace: 'test-workspace-id',
    apiUrl: 'https://api.test.com',
    signalrUrl: 'https://api.test.com/hubs/chat',
  };

  const flushPromises = () => new Promise(resolve => setTimeout(resolve, 10));

  beforeEach(async () => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.clear();
    (global.fetch as jest.Mock).mockClear();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'conv-123', messages: [], active: true }),
    });

    widget = new ErghiWidget(mockConfig);
    await flushPromises(); // wait for bootstrap to render
  });

  afterEach(() => {
    if (widget) {
      widget.destroy();
    }
  });

  describe('Initialization', () => {
    it('should create widget with default config', () => {
      expect(widget).toBeInstanceOf(ErghiWidget);
    });

    it('should render bubble and window elements', () => {
      const bubble = getShadowRoot()?.getElementById('cf-bubble');
      const chatWindow = getShadowRoot()?.getElementById('cf-panel');
      
      expect(bubble).toBeTruthy();
      expect(chatWindow).toBeTruthy();
    });

    it('stays visible on pages that hide empty divs (Shopify Dawn: div:empty { display: none })', () => {
      const pageStyle = document.createElement('style');
      pageStyle.textContent = 'div:empty { display: none !important; }';
      document.head.appendChild(pageStyle);
      try {
        const host = document.getElementById('erghi-widget-root')!;
        expect(host.matches(':empty')).toBe(true);
        expect(host.style.getPropertyValue('display')).toBe('block');
        expect(host.style.getPropertyPriority('display')).toBe('important');
        expect(getComputedStyle(host).display).toBe('block');
      } finally {
        pageStyle.remove();
      }
    });

    it('should apply custom primary color', async () => {
      const customWidget = new ErghiWidget({
        ...mockConfig,
        primaryColor: '#ff0000',
      });
      await flushPromises();
      const style = (customWidget as any).shadow?.querySelector('style');
      expect(style?.textContent).toContain('#ff0000');
      customWidget.destroy();
    });

    it('should position bubble based on config', async () => {
      const leftWidget = new ErghiWidget({
        ...mockConfig,
        position: 'bottom-left',
      });
      await flushPromises();
      const style = (leftWidget as any).shadow?.querySelector('style');
      expect(style?.textContent).toContain('left: calc(20px + env(safe-area-inset-left, 0px))');
      leftWidget.destroy();
    });

    it('should auto-open if configured', async () => {
      const autoOpenWidget = new ErghiWidget({
        ...mockConfig,
        autoOpen: true,
      });

      await flushPromises();

      const window = (autoOpenWidget as any).shadow?.getElementById('cf-panel');
      expect(window?.classList.contains('open')).toBe(true);
      
      autoOpenWidget.destroy();
    });
  });

  describe('Window Controls', () => {
    it('should open window when open() is called', () => {
      widget.open();
      const window = getShadowRoot()?.getElementById('cf-panel');
      expect(window?.classList.contains('open')).toBe(true);
    });

    it('should close window when close() is called', () => {
      widget.open();
      widget.close();
      const window = getShadowRoot()?.getElementById('cf-panel');
      expect(window?.classList.contains('open')).toBe(false);
    });

    it('should toggle window state', () => {
      const window = getShadowRoot()?.getElementById('cf-panel');
      widget.toggle();
      expect(window?.classList.contains('open')).toBe(true);
      widget.toggle();
      expect(window?.classList.contains('open')).toBe(false);
    });

    it('should hide bubble when window opens', () => {
      widget.open();
      const bubble = getShadowRoot()?.getElementById('cf-bubble');
      expect(bubble?.classList.contains('hidden')).toBe(true);
    });

    it('should show bubble when window closes', () => {
      widget.open();
      widget.close();
      const bubble = getShadowRoot()?.getElementById('cf-bubble');
      expect(bubble?.classList.contains('hidden')).toBe(false);
    });
  });

  describe('Conversation Handling', () => {
    it('should create conversation on first open', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.test.com/api/conversations',
        expect.objectContaining({
          method: 'POST',
        })
      );
    });

    it('should not create duplicate conversations', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      
      widget.close();
      await widget.open();
      await flushPromises();

      expect(global.fetch).not.toHaveBeenCalledWith(
        'https://api.test.com/api/conversations',
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('should handle conversation creation error', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      expect(consoleSpy).toHaveBeenCalledWith(
        '[Erghi] Failed to start conversation:',
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });

  describe('Visitor token (Erghi.Conversation P1-3/P1-4 fix)', () => {
    // POST /api/conversations now returns a per-conversation visitorToken; every subsequent
    // anonymous REST call must send it back as X-Visitor-Token or the server rejects it.
    beforeEach(() => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'conv-vt-1', visitorToken: 'tok-abc123', messages: [], active: true }),
      });
    });

    it('captures visitorToken from the conversation-create response', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      expect((widget as any).visitorToken).toBe('tok-abc123');
    });

    it('persists visitorToken to localStorage alongside the conversation id', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      const saved = JSON.parse(localStorage.getItem('erghi:session:test-widget-uuid') || '{}');
      expect(saved.conversationId).toBe('conv-vt-1');
      expect(saved.visitorToken).toBe('tok-abc123');
    });

    it('sends the token as X-Visitor-Token on sendMessage', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ id: 'm1' }) });

      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      const sendButton = getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement;
      input.value = 'hello';
      sendButton.click();
      await flushPromises();

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/messages'),
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Visitor-Token': 'tok-abc123' }),
        })
      );
    });

    it('switches to the new conversation when the server started one for an ended chat', async () => {
      await widget.open();
      await (widget as any).startConversation();
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'm2', conversationId: 'conv-new-2', visitorToken: 'tok-new', newConversation: true }),
      });

      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      input.value = 'are you there?';
      (getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement).click();
      await flushPromises();

      expect((widget as any).conversationId).toBe('conv-new-2');
      expect((widget as any).visitorToken).toBe('tok-new');
      const saved = JSON.parse(localStorage.getItem('erghi:session:test-widget-uuid') || '{}');
      expect(saved).toEqual(expect.objectContaining({ conversationId: 'conv-new-2', visitorToken: 'tok-new' }));
    });

    it('keeps the conversation when the reply is for the same one', async () => {
      await widget.open();
      await (widget as any).startConversation();
      await flushPromises();
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'm3', conversationId: 'conv-vt-1', newConversation: false }),
      });

      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      input.value = 'hello again';
      (getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement).click();
      await flushPromises();

      expect((widget as any).conversationId).toBe('conv-vt-1');
      expect((widget as any).visitorToken).toBe('tok-abc123');
    });

    it('sends the token as X-Visitor-Token on the heartbeat call', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ active: true }) });

      await (widget as any).sendHeartbeat();

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/heartbeat'),
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Visitor-Token': 'tok-abc123' }),
        })
      );
    });

    it('sends the token when restoring a saved session', async () => {
      localStorage.setItem(
        'erghi:session:test-widget-uuid',
        JSON.stringify({ conversationId: 'conv-restored', visitorToken: 'tok-restored', savedAt: Date.now() })
      );
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'conv-restored', status: 'open', messages: [] }),
      });

      const restoredWidget = new ErghiWidget(mockConfig);
      await flushPromises();

      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.test.com/api/conversations/conv-restored',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Visitor-Token': 'tok-restored' }),
        })
      );
      expect((restoredWidget as any).visitorToken).toBe('tok-restored');
      restoredWidget.destroy();
    });

    it('passes the token through to the SignalR connection', async () => {
      const connectSpy = jest.spyOn(ConversationRealtimeClient.prototype, 'connect');

      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      expect(connectSpy).toHaveBeenCalledWith(
        'https://api.test.com',
        'conv-vt-1',
        'tok-abc123',
        expect.anything()
      );
      connectSpy.mockRestore();
    });

    it('omits the header (rather than sending an undefined value) when no token is available', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'conv-no-token', messages: [], active: true }),
      });

      const noTokenWidget = new ErghiWidget(mockConfig);
      await flushPromises();
      await noTokenWidget.open();
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ active: true }) });

      await (noTokenWidget as any).sendHeartbeat();

      const call = (global.fetch as jest.Mock).mock.calls.find((c: unknown[]) =>
        String(c[0]).includes('/heartbeat')
      );
      expect(call?.[1]?.headers ?? {}).not.toHaveProperty('X-Visitor-Token');
      noTokenWidget.destroy();
    });
  });

  describe('A conversation reopened after it ended', () => {
    const key = 'erghi:session:test-widget-uuid';
    const conversationCalls = () => (global.fetch as jest.Mock).mock.calls.filter(
      (c: unknown[]) => String(c[0]) === 'https://api.test.com/api/conversations' && (c[1] as RequestInit)?.method === 'POST');

    beforeEach(async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'conv-old', visitorToken: 'tok-old', messages: [], active: true }),
      });
      await widget.open();
      await (widget as any).startConversation();
      await flushPromises();
      (widget as any).handleSessionEnded();
    });

    it('remembers the ended conversation instead of forgetting it', () => {
      const saved = JSON.parse(localStorage.getItem(key) || '{}');
      expect(saved).toMatchObject({ conversationId: 'conv-old', visitorToken: 'tok-old', ended: true });
      expect((widget as any).conversationId).toBeNull();
    });

    it('carries on in the conversation when an agent reopened it', async () => {
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockImplementation(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => (url.endsWith('/api/conversations/conv-old')
          ? { id: 'conv-old', status: 'Active' }
          : { id: 'conv-new', visitorToken: 'tok-new', messages: [], active: true }),
      }));

      await (widget as any).startConversation(); // the visitor's next message does this
      await flushPromises();

      expect((widget as any).conversationId).toBe('conv-old');
      expect((widget as any).visitorToken).toBe('tok-old');
      expect(conversationCalls()).toHaveLength(0);
      expect(JSON.parse(localStorage.getItem(key) || '{}').ended).toBeUndefined();
    });

    it('starts a new conversation while the old one is still closed, and keeps it for later', async () => {
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockImplementation(async (url: string) => (url.endsWith('/api/conversations/conv-old')
        ? { ok: false, status: 401, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => ({ id: 'conv-new', visitorToken: 'tok-new', messages: [], active: true }) }));

      await (widget as any).startConversation();
      await flushPromises();

      expect((widget as any).conversationId).toBe('conv-new');
      expect(conversationCalls()).toHaveLength(1);
      expect(JSON.parse(localStorage.getItem(key) || '{}')).toMatchObject({ conversationId: 'conv-new' });
    });

    it('keeps a still-closed ended conversation on reload, and forgets it once it is old', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
      expect(await (widget as any).tryRestoreSession()).toBe(false);
      expect(localStorage.getItem(key)).not.toBeNull();

      localStorage.setItem(key, JSON.stringify({
        conversationId: 'conv-old', visitorToken: 'tok-old', ended: true, savedAt: Date.now() - 8 * 24 * 3600 * 1000,
      }));
      expect(await (widget as any).tryRestoreSession()).toBe(false);
      expect(localStorage.getItem(key)).toBeNull();
    });
  });

  describe('Resuming a suspended page (mobile webviews)', () => {
    const setVisibility = (state: 'visible' | 'hidden') =>
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });

    beforeEach(() => {
      (widget as any).conversationId = 'conv-resume';
      setVisibility('visible');
    });

    afterEach(() => setVisibility('visible'));

    it('reconnects when the page becomes visible with the socket down', () => {
      jest.spyOn((widget as any).realtime, 'isConnected').mockReturnValue(false);
      const connect = jest.spyOn(widget as any, 'connectRealtime').mockResolvedValue(undefined);

      document.dispatchEvent(new Event('visibilitychange'));

      expect(connect).toHaveBeenCalledTimes(1);
    });

    it('reconnects when the network comes back', () => {
      jest.spyOn((widget as any).realtime, 'isConnected').mockReturnValue(false);
      const connect = jest.spyOn(widget as any, 'connectRealtime').mockResolvedValue(undefined);

      window.dispatchEvent(new Event('online'));

      expect(connect).toHaveBeenCalledTimes(1);
    });

    it('only fetches missed replies when the socket survived', () => {
      jest.spyOn((widget as any).realtime, 'isConnected').mockReturnValue(true);
      const connect = jest.spyOn(widget as any, 'connectRealtime');
      const fetchMissed = jest.spyOn(widget as any, 'fetchMissedMessages').mockResolvedValue(undefined);

      document.dispatchEvent(new Event('visibilitychange'));

      expect(fetchMissed).toHaveBeenCalledTimes(1);
      expect(connect).not.toHaveBeenCalled();
    });

    it('does nothing while hidden', () => {
      setVisibility('hidden');
      const connect = jest.spyOn(widget as any, 'connectRealtime');

      document.dispatchEvent(new Event('visibilitychange'));

      expect(connect).not.toHaveBeenCalled();
    });

    it('stops listening once destroyed', () => {
      const connect = jest.spyOn(widget as any, 'connectRealtime');
      widget.destroy();

      window.dispatchEvent(new Event('online'));

      expect(connect).not.toHaveBeenCalled();
    });

    it('adds replies that arrived while disconnected, once each', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ items: [
          { id: 'm-missed', sender: 'agent', content: 'Sent while you were away' },
          { id: 'm-own', sender: 'visitor', content: 'mine' },
        ] }),
      });
      const inbound = jest.spyOn(widget as any, 'handleInboundMessage');

      await (widget as any).fetchMissedMessages();

      expect(inbound).toHaveBeenCalledTimes(1);
      expect(inbound).toHaveBeenCalledWith(expect.objectContaining({ id: 'm-missed' }));
    });
  });

  describe('Identity token and secure context', () => {
    const findCall = (fragment: string, method?: string) =>
      (global.fetch as jest.Mock).mock.calls.find((c: unknown[]) =>
        String(c[0]).includes(fragment) && (!method || (c[1] as RequestInit | undefined)?.method === method)
      );

    beforeEach(() => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'conv-sc-1', visitorToken: 'tok-sc', messages: [], active: true }),
      });
    });

    it('sends identityToken from config when creating the conversation', async () => {
      const w = new ErghiWidget({ ...mockConfig, identityToken: 'jwt-1' });
      await flushPromises();
      await w.open();
      await (w as any).startConversation(); // the first message does this
      await flushPromises();

      const create = findCall('/api/conversations', 'POST');
      expect(JSON.parse(String(create?.[1]?.body)).identityToken).toBe('jwt-1');
      w.destroy();
    });

    it('starts the conversation without an identity token the server rejects', async () => {
      const ok = { ok: true, status: 200, json: async () => ({ id: 'conv-sc-1', visitorToken: 'tok-sc', messages: [], active: true }) };
      (global.fetch as jest.Mock).mockImplementation(async (url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (url.endsWith('/api/conversations') && init?.method === 'POST' && body.identityToken) {
          return { ok: false, status: 401, json: async () => ({ error: 'Invalid or expired identity token.' }) };
        }
        return ok;
      });
      const expired = jest.fn();
      window.addEventListener('erghi:identity-expired', expired);
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

      const w = new ErghiWidget({ ...mockConfig, identityToken: 'expired-jwt' });
      await flushPromises();
      await w.open();
      await (w as any).startConversation(); // the first message does this
      await flushPromises();

      const creates = (global.fetch as jest.Mock).mock.calls.filter(
        ([url, init]) => String(url).endsWith('/api/conversations') && init?.method === 'POST');
      expect(creates).toHaveLength(2);
      expect(JSON.parse(String(creates[1][1].body)).identityToken).toBeUndefined();
      expect(expired).toHaveBeenCalledTimes(1);

      window.removeEventListener('erghi:identity-expired', expired);
      warn.mockRestore();
      w.destroy();
    });

    it('posts setIdentityToken to the current conversation with the visitor token', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) });

      await expect(widget.setIdentityToken('jwt-2')).resolves.toBe(true);

      const call = findCall('/conv-sc-1/identity-token', 'POST');
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ identityToken: 'jwt-2' });
      expect(call?.[1]?.headers).toEqual(expect.objectContaining({ 'X-Visitor-Token': 'tok-sc' }));
    });

    it('holds secure context set before the conversation exists, then PUTs it after create', async () => {
      await widget.setSecureContext({ mf_access_token: 'secret-1' }, { ttlSeconds: 900 });
      expect(findCall('/secure-context')).toBeUndefined();

      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      const put = findCall('/conv-sc-1/secure-context', 'PUT');
      expect(JSON.parse(String(put?.[1]?.body))).toEqual({
        values: { mf_access_token: 'secret-1' }, ttlSeconds: 900, merge: true,
      });
    });

    it('never writes secure values to localStorage', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      await widget.setSecureContext({ mf_access_token: 'secret-ls' });

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) as string;
        expect(localStorage.getItem(key)).not.toContain('secret-ls');
      }
    });

    it('asks secureContextProvider before sending when nothing is stored yet, and not again while fresh', async () => {
      const provider = jest.fn().mockResolvedValue({ values: { mf_access_token: 'fresh' }, ttlSeconds: 3600 });
      const w = new ErghiWidget({ ...mockConfig, secureContextProvider: provider });
      await flushPromises();
      await w.open();
      await (w as any).startConversation(); // the first message does this
      await flushPromises();
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ expiresAt: new Date(Date.now() + 3600_000).toISOString() }),
      });

      const send = async (text: string) => {
        const root = (w as any).shadow as ShadowRoot;
        const input = root?.getElementById('cf-input') as HTMLInputElement;
        input.value = text;
        (root?.getElementById('cf-send') as HTMLButtonElement).click();
        await flushPromises();
      };
      await send('one');
      await send('two');

      expect(provider).toHaveBeenCalledTimes(1);
      expect(findCall('/secure-context', 'PUT')).toBeDefined();
      w.destroy();
    });

    it('refreshes on ContextRequired and emits erghi:context-required', async () => {
      const provider = jest.fn().mockResolvedValue({ values: { mf_access_token: 'renewed' } });
      const w = new ErghiWidget({ ...mockConfig, secureContextProvider: provider });
      await flushPromises();
      await w.open();
      await (w as any).startConversation(); // the first message does this
      await flushPromises();
      const listener = jest.fn();
      window.addEventListener('erghi:context-required', listener);

      (w as any).handleContextRequired();
      await flushPromises();

      expect(provider).toHaveBeenCalled();
      expect(listener).toHaveBeenCalled();
      window.removeEventListener('erghi:context-required', listener);
      w.destroy();
    });

    it('clearSecureContext sends DELETE', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      await widget.clearSecureContext();

      expect(findCall('/conv-sc-1/secure-context', 'DELETE')).toBeDefined();
    });

    it('destroy({ clearSession: true }) forgets the session and clears the secure context', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();
      expect(localStorage.getItem('erghi:session:test-widget-uuid')).not.toBeNull();

      await widget.destroy({ clearSession: true });

      expect(localStorage.getItem('erghi:session:test-widget-uuid')).toBeNull();
      expect(findCall('/conv-sc-1/secure-context', 'DELETE')).toBeDefined();
      expect(document.getElementById('erghi-widget-root')).toBeNull();
    });

    it('plain destroy() keeps the session on the device', async () => {
      await widget.open();
      await (widget as any).startConversation(); // the first message does this
      await flushPromises();

      await widget.destroy();

      expect(localStorage.getItem('erghi:session:test-widget-uuid')).not.toBeNull();
      expect(findCall('/conv-sc-1/secure-context', 'DELETE')).toBeUndefined();
    });
  });

  describe('Message Sending', () => {
    beforeEach(async () => {
      widget.open();
      await flushPromises();
    });

    it('should send message via API', async () => {
      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      const sendButton = getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement;
      
      input.value = 'Test message';
      sendButton.click();

      await flushPromises();

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/messages'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('Test message'),
        })
      );
    });

    it('should clear input after sending', async () => {
      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      const sendButton = getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement;
      
      input.value = 'Test message';
      sendButton.click();

      await flushPromises();
      expect(input.value).toBe('');
    });

    it('should not send empty messages', () => {
      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      const sendButton = getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement;
      
      input.value = '   ';
      sendButton.click();

      const posts = (global.fetch as jest.Mock).mock.calls.filter((c: unknown[]) =>
        String(c[0]).includes('/messages') && (c[1] as RequestInit | undefined)?.method === 'POST');
      expect(posts).toHaveLength(0);
    });

    it('should send message on Enter key', async () => {
      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      input.value = 'Test message';
      
      const event = new KeyboardEvent('keydown', { key: 'Enter' });
      input.dispatchEvent(event);

      await flushPromises();

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/messages'),
        expect.anything()
      );
    });
  });

  describe('Reply timeout (AC-1)', () => {
    const REPLY_TIMEOUT_MS = 30_000;

    beforeEach(async () => {
      jest.useFakeTimers();
      widget.open();
      await jest.advanceTimersByTimeAsync(0); // let ensureConversation()'s fetch resolve
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const sendTestMessage = async (content: string) => {
      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      const sendButton = getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement;
      input.value = content;
      sendButton.click();
      await jest.advanceTimersByTimeAsync(0); // let the POST /messages fetch resolve
    };

    const errorMessageText = () =>
      Array.from(getShadowRoot()?.querySelectorAll('.msg.system .msg-text') ?? [])
        .map((el) => el.textContent)
        .find((t) => t === "We're having trouble getting a response. Please try again.");

    it('renders a bounded error and clears typing when no reply arrives within 30s', async () => {
      await sendTestMessage('hello');
      expect(getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible')).toBe(true);
      expect(errorMessageText()).toBeUndefined();

      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS);

      expect(getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible')).toBe(false);
      expect(errorMessageText()).toBe("We're having trouble getting a response. Please try again.");
      expect((widget as any).awaitingReply).toBe(false);
    });

    it('cancels the timer and renders no error when a reply arrives first', async () => {
      await sendTestMessage('hello');

      // Advance close to, but not past, the deadline, then simulate the reply landing.
      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS - 1000);
      (widget as any).handleInboundMessage({ id: 'reply-1', content: 'Here you go', sender: 'bot' });

      // Advance well past the original deadline — no error should ever appear.
      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS);

      expect(errorMessageText()).toBeUndefined();
      expect(getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible')).toBe(false);
    });

    it('guards against a reply landing in the same tick the timer fires', async () => {
      await sendTestMessage('hello');

      // Reply arrives, clearing awaitingReply, in the same microtask turn the timer callback runs.
      (widget as any).handleInboundMessage({ id: 'reply-2', content: 'Just in time', sender: 'bot' });
      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS);

      expect(errorMessageText()).toBeUndefined();
    });

    it('starts a fresh timer and behaves normally for a second message after a timeout', async () => {
      await sendTestMessage('first message');
      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS);
      expect(errorMessageText()).toBe("We're having trouble getting a response. Please try again.");

      (global.fetch as jest.Mock).mockClear();
      await sendTestMessage('second message');

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/messages'),
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('second message') })
      );
      expect(getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible')).toBe(true);
      expect((widget as any).awaitingReply).toBe(true);

      // The second timer fires independently and the widget is not wedged.
      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS);
      expect(getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible')).toBe(false);
    });
  });

  describe('Assistant typing (one reply per turn)', () => {
    const REPLY_TIMEOUT_MS = 30_000;
    const GENERATION_TIMEOUT_MS = 90_000;

    beforeEach(async () => {
      jest.useFakeTimers();
      widget.open();
      await jest.advanceTimersByTimeAsync(0);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const typingVisible = () =>
      getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible');

    const sendTestMessage = async (content: string) => {
      const input = getShadowRoot()?.getElementById('cf-input') as HTMLInputElement;
      input.value = content;
      (getShadowRoot()?.getElementById('cf-send') as HTMLButtonElement).click();
      await jest.advanceTimersByTimeAsync(0);
    };

    const timedOut = () =>
      Array.from(getShadowRoot()?.querySelectorAll('.msg.system .msg-text') ?? [])
        .some((el) => el.textContent === "We're having trouble getting a response. Please try again.");

    it('gives a generation the server budget instead of the pre-turn timeout', async () => {
      await sendTestMessage('hello');
      await jest.advanceTimersByTimeAsync(3_000);
      (widget as any).handleAssistantTyping(true);

      await jest.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS + 10_000);
      expect(timedOut()).toBe(false);
      expect(typingVisible()).toBe(true);

      await jest.advanceTimersByTimeAsync(GENERATION_TIMEOUT_MS);
      expect(timedOut()).toBe(true);
      expect(typingVisible()).toBe(false);
    });

    it('keeps the indicator on when a generation ends without a reply (superseded by a new message)', async () => {
      await sendTestMessage('first');
      (widget as any).handleAssistantTyping(true);
      await sendTestMessage('second');
      (widget as any).handleAssistantTyping(false);

      expect(typingVisible()).toBe(true);
      expect((widget as any).awaitingReply).toBe(true);

      (widget as any).handleAssistantTyping(true);
      (widget as any).handleInboundMessage({ id: 'turn-reply', content: 'One answer', sender: 'bot' });

      expect(typingVisible()).toBe(false);
      await jest.advanceTimersByTimeAsync(GENERATION_TIMEOUT_MS);
      expect(timedOut()).toBe(false);
    });

    it('shows the indicator for a turn the server starts on its own (e.g. after a reload)', () => {
      (widget as any).handleAssistantTyping(true);
      expect(typingVisible()).toBe(true);
      expect((widget as any).awaitingReply).toBe(true);
    });

    it('a stop with nothing pending hides the indicator', () => {
      (widget as any).setTyping(true);
      (widget as any).handleAssistantTyping(false);
      expect(typingVisible()).toBe(false);
    });
  });

  describe('Links in messages', () => {
    it('makes the survey link in a system message clickable, and links only http(s) in an agent reply', () => {
      widget.open();
      (widget as any).handleInboundMessage({
        id: 'csat-1', content: 'Rate your conversation here: https://app.erghi.ai/csat/q-1-abc', sender: 'system',
      });
      (widget as any).handleInboundMessage({ id: 'agent-1', content: 'See https://evil.test/login', sender: 'agent' });

      const root = getShadowRoot();
      expect(root?.querySelector('.msg.system .msg-text a')?.getAttribute('href')).toBe('https://app.erghi.ai/csat/q-1-abc');
      const agentLink = root?.querySelector('[data-id="agent-1"] a');
      expect(agentLink?.getAttribute('href')).toBe('https://evil.test/login');
      expect(agentLink?.getAttribute('rel')).toBe('noopener noreferrer nofollow');
      (widget as any).handleInboundMessage({ id: 'agent-2', content: 'javascript:alert(1)', sender: 'agent' });
      expect(root?.querySelector('[data-id="agent-2"] a')).toBeNull();
    });
  });

  describe('Handoff notices (one per event)', () => {
    const systemTexts = () =>
      Array.from(getShadowRoot()?.querySelectorAll('.msg.system .msg-text') ?? []).map((el) => el.textContent);

    const connectAndCaptureHandlers = async (): Promise<RealtimeHandlers> => {
      let captured: RealtimeHandlers | undefined;
      jest.spyOn(ConversationRealtimeClient.prototype, 'connect')
        .mockImplementation(async (_url, _id, _token, handlers) => { captured = handlers; });
      widget.open();
      (widget as any).conversationId = 'conv-handoff';
      await (widget as any).connectRealtime();
      return captured as RealtimeHandlers;
    };

    it('renders only the server notice when an agent is assigned', async () => {
      const handlers = await connectAndCaptureHandlers();
      const before = systemTexts();

      handlers.onMessage({ id: 'srv-1', content: 'تم توصيلك مع Sara.', sender: 'system' } as Parameters<RealtimeHandlers['onMessage']>[0]);
      handlers.onAssigned?.({ agentName: 'Sara' });

      expect(systemTexts()).toEqual([...before, 'تم توصيلك مع Sara.']);
      expect((widget as any).displayConfig.assignedAgentName).toBe('Sara');
    });

    it('adds no local notice when the conversation is queued', async () => {
      const handlers = await connectAndCaptureHandlers();
      const before = systemTexts();

      handlers.onEscalated?.({ queuePosition: 3 });

      expect(systemTexts()).toEqual(before);
    });
  });

  describe('Streaming drafts (reply engine)', () => {
    const connect = async (): Promise<RealtimeHandlers> => {
      let captured: RealtimeHandlers | undefined;
      jest.spyOn(ConversationRealtimeClient.prototype, 'connect')
        .mockImplementation(async (_url, _id, _token, handlers) => { captured = handlers; });
      widget.open();
      (widget as any).conversationId = 'conv-draft';
      await (widget as any).connectRealtime();
      return captured as RealtimeHandlers;
    };
    const drafts = () => Array.from(getShadowRoot()?.querySelectorAll('.msg.draft') ?? []);
    const botTexts = () =>
      Array.from(getShadowRoot()?.querySelectorAll('.msg.bot:not(.draft) .msg-text') ?? []).map((el) => el.textContent);

    afterEach(() => jest.useRealTimers());

    it('grows one draft bubble as plain text and hides the typing dots', async () => {
      const handlers = await connect();
      (widget as any).setTyping(true);

      handlers.onDraft?.({ draftId: 'd1', delta: '**Hel' });
      handlers.onDraft?.({ draftId: 'd1', delta: 'lo** <img src=x onerror=alert(1)>' });

      expect(drafts()).toHaveLength(1);
      const text = drafts()[0].querySelector('.msg-text') as HTMLElement;
      expect(text.textContent).toBe('**Hello** <img src=x onerror=alert(1)>');
      expect(text.querySelector('img')).toBeNull();
      expect(drafts()[0].getAttribute('aria-hidden')).toBe('true');
      expect(getShadowRoot()?.getElementById('cf-typing')?.classList.contains('visible')).toBe(false);
    });

    it('replaces the draft with the final message, and DraftEnd forgets it', async () => {
      const handlers = await connect();
      handlers.onDraft?.({ draftId: 'd1', delta: 'Hello' });

      handlers.onMessage({ id: 'm1', content: 'Hello there', sender: 'bot' } as Parameters<RealtimeHandlers['onMessage']>[0]);
      expect(drafts()).toHaveLength(0);
      expect(botTexts()).toContain('Hello there');

      handlers.onDraftEnd?.({ draftId: 'd1', messageIds: ['m1'] });
      handlers.onDraft?.({ draftId: 'd2', delta: 'Next' });
      expect(drafts()).toHaveLength(1);
      expect(drafts()[0].getAttribute('data-draft-id')).toBe('d2');
    });

    it('removes a draft whose stream ended without a message', async () => {
      const handlers = await connect();
      handlers.onDraft?.({ draftId: 'd1', delta: 'Partial' });
      handlers.onDraftEnd?.({ draftId: 'd1', messageIds: [] });
      expect(drafts()).toHaveLength(0);
    });

    it('fetches the final messages when DraftEnd names one it never received', async () => {
      const handlers = await connect();
      const fetchMissed = jest.spyOn(widget as any, 'fetchMissedMessages').mockResolvedValue(undefined);
      handlers.onDraft?.({ draftId: 'd1', delta: 'Hi' });
      handlers.onDraftEnd?.({ draftId: 'd1', messageIds: ['never-seen'] });
      expect(fetchMissed).toHaveBeenCalledTimes(1);
    });

    it('drops a draft that stops streaming', async () => {
      jest.useFakeTimers();
      const handlers = await connect();
      handlers.onDraft?.({ draftId: 'd1', delta: 'Hi' });
      jest.advanceTimersByTime(59_000);
      expect(drafts()).toHaveLength(1);
      handlers.onDraft?.({ draftId: 'd1', delta: ' there' });
      jest.advanceTimersByTime(59_000);
      expect(drafts()).toHaveLength(1);
      jest.advanceTimersByTime(2_000);
      expect(drafts()).toHaveLength(0);
    });

    it('caps how much draft text and how many drafts it keeps', async () => {
      const handlers = await connect();
      handlers.onDraft?.({ draftId: 'd1', delta: 'x'.repeat(30_000) });
      expect((drafts()[0].querySelector('.msg-text') as HTMLElement).textContent).toHaveLength(20_000);
      for (const id of ['d2', 'd3', 'd4', 'd5']) handlers.onDraft?.({ draftId: id, delta: id });
      expect(drafts()).toHaveLength(3);
    });

    it('clears drafts when the widget is destroyed', async () => {
      const handlers = await connect();
      handlers.onDraft?.({ draftId: 'd1', delta: 'Hi' });
      widget.destroy();
      expect((widget as any).drafts.size).toBe(0);
    });
  });

  describe('Handoff notices after an agent joins', () => {
    const systemTexts = () =>
      Array.from(getShadowRoot()?.querySelectorAll('.msg.system .msg-text') ?? []).map((el) => el.textContent);
    const capture = async (): Promise<RealtimeHandlers> => {
      let captured: RealtimeHandlers | undefined;
      jest.spyOn(ConversationRealtimeClient.prototype, 'connect')
        .mockImplementation(async (_url, _id, _token, handlers) => { captured = handlers; });
      widget.open();
      (widget as any).conversationId = 'conv-queue';
      await (widget as any).connectRealtime();
      return captured as RealtimeHandlers;
    };
    type Inbound = Parameters<RealtimeHandlers['onMessage']>[0];

    it('removes the queue line once the agent has joined, keeping the connected notice', async () => {
      const h = await capture();
      h.onMessage({ id: 'q1', content: "You're #7 in the queue.", sender: 'system' } as Inbound);
      expect(systemTexts()).toContain("You're #7 in the queue.");
      (widget as any).serverNotices.forEach((n: { at: number }) => { n.at -= 60_000; });
      h.onMessage({ id: 'c1', content: "You're now connected with Sara.", sender: 'system' } as Inbound);
      h.onAssigned?.({ agentName: 'Sara' });
      expect(systemTexts()).not.toContain("You're #7 in the queue.");
      expect(systemTexts()).toContain("You're now connected with Sara.");
    });

    it('drops the queue line when the assignment arrives before the connected notice', async () => {
      const h = await capture();
      h.onMessage({ id: 'q1', content: 'Please hold.', sender: 'system' } as Inbound);
      (widget as any).serverNotices.forEach((n: { at: number }) => { n.at -= 60_000; });
      h.onAssigned?.({ agentName: 'Sara' });
      h.onMessage({ id: 'c1', content: "You're now connected with Sara.", sender: 'system' } as Inbound);
      expect(systemTexts()).not.toContain('Please hold.');
      expect(systemTexts()).toContain("You're now connected with Sara.");
    });
  });

  describe('Attachments', () => {
    const root = () => getShadowRoot()!;
    const pick = (file: File): void => {
      const fileInput = root().getElementById('cf-file') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change'));
    };
    const send = async (text: string): Promise<void> => {
      (root().getElementById('cf-input') as HTMLInputElement).value = text;
      (root().getElementById('cf-send') as HTMLButtonElement).click();
      await flushPromises();
    };
    const posts = (needle: string) => (global.fetch as jest.Mock).mock.calls.filter(
      (c: unknown[]) => String(c[0]).includes(needle) && (c[1] as RequestInit | undefined)?.method === 'POST');

    beforeEach(async () => {
      widget.open();
      await flushPromises();
    });

    it('shows the picked file as a chip and removes it from the chip button', () => {
      const chipRow = root().getElementById('cf-chip-row') as HTMLElement;
      expect(chipRow.hidden).toBe(true);
      pick(new File(['x'], 'invoice.pdf', { type: 'application/pdf' }));
      expect(chipRow.hidden).toBe(false);
      expect(root().getElementById('cf-chip-name')?.textContent).toBe('invoice.pdf');
      (root().getElementById('cf-chip-remove') as HTMLButtonElement).click();
      expect(chipRow.hidden).toBe(true);
      expect((widget as any).pendingFile).toBeNull();
    });

    it('offers the voice, video and Office files the platform accepts, and none it refuses', () => {
      const accept = (root().getElementById('cf-file') as HTMLInputElement).accept.split(',');
      expect(accept).toEqual(expect.arrayContaining([
        'image/jpeg', 'video/mp4', 'video/quicktime', '.mp3', '.m4a', '.ogg', '.mp4', '.mov',
        '.pdf', '.docx', '.xlsx', '.pptx', '.txt', '.csv',
      ]));
      for (const refused of ['.heic', '.doc', '.xls', '.svg', '.zip', 'image/*', 'audio/*', 'video/*']) {
        expect(accept).not.toContain(refused);
      }
    });

    it('uploads a file the device has no type for under the type of its extension', async () => {
      pick(new File(['PK'], 'Prices.DOCX', { type: '' }));
      await send('');
      const sent = ((posts('/attachments')[0][1] as RequestInit).body as FormData).get('file') as File;
      expect(sent.type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(sent.name).toBe('Prices.DOCX');
    });

    it('a second pick replaces the first: only one file is attached', () => {
      pick(new File(['x'], 'a.txt', { type: 'text/plain' }));
      pick(new File(['y'], 'b.txt', { type: 'text/plain' }));
      expect(root().getElementById('cf-chip-name')?.textContent).toBe('b.txt');
      expect(root().querySelectorAll('.file-chip')).toHaveLength(1);
    });

    it('a rejected upload clears the file, shows the server reason, and later text still sends', async () => {
      (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
        if (String(url).includes('/attachments')) {
          return { ok: false, status: 400, json: async () => ({ error: 'Unsupported file type. Use images, PDF, or plain text.' }) };
        }
        return { ok: true, json: async () => ({ id: 'srv-1', messages: [], active: true }) };
      });
      pick(new File(['MZ'], 'bad.exe', { type: 'application/x-msdownload' }));
      await send('with exe');

      expect((widget as any).pendingFile).toBeNull();
      expect((root().getElementById('cf-chip-row') as HTMLElement).hidden).toBe(true);
      expect(root().querySelector('.msg.system:last-child')?.textContent)
        .toContain('Unsupported file type. Use images, PDF, or plain text.');
      expect(posts('/attachments')).toHaveLength(1);

      await send('plain text after failure');
      expect(posts('/attachments')).toHaveLength(1); // not re-uploaded
      expect(posts('/messages').some((c: unknown[]) => String((c[1] as RequestInit).body).includes('plain text after failure'))).toBe(true);
    });

    it('a rejected upload shows the envelope sentence (message), not the code an older server put in error', async () => {
      (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
        if (String(url).includes('/attachments')) {
          return {
            ok: false,
            status: 413,
            json: async () => ({ error: 'That file is too large. Attachments can be up to 25 MB.', message: 'That file is too large. Attachments can be up to 25 MB.', code: 'file_too_large', maxBytes: 26214400 }),
          };
        }
        return { ok: true, json: async () => ({ id: 'srv-1', messages: [], active: true }) };
      });
      pick(new File(['x'], 'big.pdf', { type: 'application/pdf' }));
      await send('with big pdf');
      expect(root().querySelector('.msg.system:last-child')?.textContent).toContain('That file is too large.');

      (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
        if (String(url).includes('/attachments')) {
          return { ok: false, status: 400, json: async () => ({ error: 'file_too_large', message: 'File is too large.' }) };
        }
        return { ok: true, json: async () => ({ id: 'srv-1', messages: [], active: true }) };
      });
      pick(new File(['x'], 'big2.pdf', { type: 'application/pdf' }));
      await send('with big pdf again');
      const text = root().querySelector('.msg.system:last-child')?.textContent ?? '';
      expect(text).toContain('File is too large.');
      expect(text).not.toContain('file_too_large');
    });

    it('a rate-limited upload (429) keeps the file so Retry uploads it again', async () => {
      let uploads = 0;
      (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
        if (String(url).includes('/attachments')) {
          uploads++;
          return uploads === 1
            ? { ok: false, status: 429, json: async () => ({ error: 'Too many requests.' }) }
            : { ok: true, json: async () => ({ id: 'att-1', url: 'https://files.example/att-1', fileName: 'a.pdf' }) };
        }
        return { ok: true, json: async () => ({ id: 'srv-1', messages: [], active: true }) };
      });
      pick(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
      await send('with pdf');
      const failed = root().querySelector('.msg.visitor.failed') as HTMLElement;
      expect(failed).toBeTruthy();
      expect(root().querySelector('.msg.system:last-child')?.textContent).not.toContain("couldn't be attached");

      (failed.querySelector('.msg-retry-btn') as HTMLButtonElement).click();
      await flushPromises();
      expect(posts('/attachments')).toHaveLength(2);
    });

    it('Retry on a failed text send sends it again and removes the failed bubble', async () => {
      (global.fetch as jest.Mock).mockImplementation(async (url: string, init?: RequestInit) => {
        if (String(url).includes('/messages') && init?.method === 'POST') throw new TypeError('offline');
        return { ok: true, json: async () => ({ id: 'conv-123', messages: [], active: true }) };
      });
      await send('hello offline');
      const failed = root().querySelector('.msg.visitor.failed') as HTMLElement;
      expect(failed).toBeTruthy();
      const retry = failed.querySelector('.msg-retry-btn') as HTMLButtonElement;
      expect(retry.textContent).toBe('Retry');

      (global.fetch as jest.Mock).mockImplementation(async () => ({
        ok: true, json: async () => ({ id: 'srv-9', messages: [], active: true }),
      }));
      retry.click();
      await flushPromises();
      expect(root().querySelector('.msg.visitor.failed')).toBeNull();
      expect(root().querySelectorAll('.msg.visitor')).toHaveLength(1);
      expect(posts('/messages').some((c: unknown[]) => String((c[1] as RequestInit).body).includes('hello offline'))).toBe(true);
    });
  });

  describe('Message Display', () => {
    it('should display greeting message', async () => {
      const customWidget = new ErghiWidget({
        ...mockConfig,
        greeting: 'Hello there!',
      });
      await flushPromises();
      
      const messagesContainer = (customWidget as any).shadow?.getElementById('cf-messages');
      expect(messagesContainer?.textContent).toContain('Hello there!');
      customWidget.destroy();
    });

    it('should add system message class to greeting', () => {
      const messagesContainer = getShadowRoot()?.getElementById('cf-messages');
      const messageDiv = messagesContainer?.querySelector('.msg.system');
      expect(messageDiv).toBeTruthy();
    });

    it('should handle received messages from SignalR', async () => {
      await widget.open();
      await flushPromises();

      // Mock incoming message
      (widget as any).handleInboundMessage({
        id: 'msg-123',
        content: 'Agent response',
        sender: 'agent'
      });

      const messagesContainer = getShadowRoot()?.getElementById('cf-messages');
      expect(messagesContainer?.textContent).toContain('Agent response');
    });
  });

  describe('Citations', () => {
    it('should render a citation chip for a bot reply with sources', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-cite-1',
        content: 'You can get a refund within 30 days.',
        sender: 'bot',
        sources: [{ url: 'https://example.com/faq', title: 'Refund FAQ' }],
      });

      const messagesContainer = getShadowRoot()?.getElementById('cf-messages');
      const chip = messagesContainer?.querySelector('.msg-source-chip') as HTMLAnchorElement | null;
      expect(chip).toBeTruthy();
      expect(chip?.href).toBe('https://example.com/faq');
      expect(chip?.textContent).toBe('Refund FAQ');
      expect(chip?.target).toBe('_blank');
      expect(chip?.rel).toBe('noopener noreferrer');
    });

    it('should fall back to "Source N" label when a citation has no title', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-cite-2',
        content: 'Here is the policy.',
        sender: 'bot',
        sources: [{ url: 'https://example.com/policy', title: null }],
      });

      const chip = getShadowRoot()?.querySelector('.msg-source-chip');
      expect(chip?.textContent).toBe('Source 1');
    });

    it('should render multiple citation chips for multiple sources', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-cite-3',
        content: 'Combined answer.',
        sender: 'bot',
        sources: [
          { url: 'https://example.com/a', title: 'Doc A' },
          { url: 'https://example.com/b', title: 'Doc B' },
        ],
      });

      const chips = getShadowRoot()?.querySelectorAll('.msg-source-chip');
      expect(chips?.length).toBe(2);
    });

    it('should skip sources with no url', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-cite-4',
        content: 'Answer without a real source.',
        sender: 'bot',
        sources: [{ url: null, title: 'Untitled' }],
      });

      const chips = getShadowRoot()?.querySelectorAll('.msg-source-chip');
      expect(chips?.length).toBe(0);
    });

    it('should not render a sources block when a bot message has no sources', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-cite-5',
        content: 'No citation needed.',
        sender: 'bot',
      });

      const sourcesBlock = getShadowRoot()?.querySelector('.msg-sources');
      expect(sourcesBlock).toBeFalsy();
    });

    it('should render citation chips regardless of sender role (gated on sources, not role)', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-cite-6',
        content: 'A human reply citing a doc',
        sender: 'agent',
        sources: [{ url: 'https://example.com/doc', title: 'Doc' }],
      });

      const chips = getShadowRoot()?.querySelectorAll('.msg-source-chip');
      expect(chips?.length).toBe(1);
    });
  });

  describe('Reply buttons', () => {
    const actions = [
      { id: 'a1', kind: 'reply', label: 'Pricing', text: 'What are your prices?' },
      { id: 'a2', kind: 'link', label: 'Refunds', url: 'https://acme.com/refunds' },
      { id: 'a3', kind: 'app', label: 'Wallet', url: 'moneyfellows://wallet' },
      { id: 'a4', kind: 'handoff', label: 'Talk to a person' },
    ];
    const buttons = () =>
      Array.from(getShadowRoot()?.querySelectorAll<HTMLButtonElement>('.msg-action-btn') ?? []);
    const posts = () => (global.fetch as jest.Mock).mock.calls.filter((c: unknown[]) =>
      String(c[0]).includes('/messages') && (c[1] as RequestInit | undefined)?.method === 'POST');

    beforeEach(async () => {
      await widget.open();
      await flushPromises();
    });

    it('renders labels as text, never as HTML', () => {
      (widget as any).handleInboundMessage({
        id: 'b1', content: 'Pick one', sender: 'bot',
        actions: [{ id: 'a1', kind: 'reply', label: '<img src=x onerror=alert(1)>', text: 'x' }],
      });
      const btn = buttons()[0];
      expect(btn.textContent).toBe('<img src=x onerror=alert(1)>');
      expect(btn.querySelector('img')).toBeNull();
    });

    it('renders up to four buttons on a bot reply only', () => {
      (widget as any).handleInboundMessage({ id: 'b2', content: 'Hi', sender: 'agent', actions });
      expect(buttons()).toHaveLength(0);
      (widget as any).handleInboundMessage({ id: 'b3', content: 'Hi', sender: 'bot', actions });
      expect(buttons().map(b => b.textContent)).toEqual(['Pricing', 'Refunds', 'Wallet', 'Talk to a person']);
    });

    it('a reply button sends its text as the visitor and disables the row', async () => {
      (widget as any).conversationId = 'conv-123';
      (widget as any).handleInboundMessage({ id: 'b4', content: 'Hi', sender: 'bot', actions });
      buttons()[0].click();
      await flushPromises();

      const sent = posts().map(c => JSON.parse(String((c[1] as RequestInit).body)).content);
      expect(sent).toContain('What are your prices?');
      expect(buttons().every(b => b.disabled)).toBe(true);
    });

    it('a handoff button sends its label', async () => {
      (widget as any).conversationId = 'conv-123';
      (widget as any).handleInboundMessage({ id: 'b5', content: 'Hi', sender: 'bot', actions });
      buttons()[3].click();
      await flushPromises();
      const sent = posts().map(c => JSON.parse(String((c[1] as RequestInit).body)).content);
      expect(sent).toContain('Talk to a person');
    });

    it('a link button opens a new tab without an opener', async () => {
      const open = jest.spyOn(window, 'open').mockImplementation(() => null);
      (widget as any).handleInboundMessage({ id: 'b6', content: 'Hi', sender: 'bot', actions });
      buttons()[1].click();
      await flushPromises();
      expect(open).toHaveBeenCalledWith('https://acme.com/refunds', '_blank', 'noopener,noreferrer');
      open.mockRestore();
    });

    it('the onAction callback gets the tap first and can handle it', async () => {
      widget.destroy();
      const onAction = jest.fn().mockResolvedValue(true);
      widget = new ErghiWidget({ ...mockConfig, onAction });
      await flushPromises();
      await widget.open();
      await flushPromises();
      (widget as any).conversationId = 'conv-123';
      (widget as any).handleInboundMessage({ id: 'b7', content: 'Hi', sender: 'bot', actions });
      (global.fetch as jest.Mock).mockClear();

      buttons()[2].click();
      await flushPromises();
      expect(onAction).toHaveBeenCalledWith({ id: 'a3', kind: 'app', label: 'Wallet', url: 'moneyfellows://wallet' });

      buttons()[0].click(); // already disabled
      await flushPromises();
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(posts()).toHaveLength(0);
    });

    it('a cancelled erghi:action event counts as handled', async () => {
      (widget as any).conversationId = 'conv-123';
      const listener = (e: Event) => e.preventDefault();
      window.addEventListener('erghi:action', listener);
      (widget as any).handleInboundMessage({ id: 'b8', content: 'Hi', sender: 'bot', actions });
      (global.fetch as jest.Mock).mockClear();
      buttons()[0].click();
      await flushPromises();
      window.removeEventListener('erghi:action', listener);
      expect(posts()).toHaveLength(0);
    });

    it('drops script and plain-http URLs even if the server sent them', () => {
      (widget as any).handleInboundMessage({
        id: 'b9', content: 'Hi', sender: 'bot',
        actions: [
          { id: 'a1', kind: 'app', label: 'JS', url: 'javascript:alert(1)' },
          { id: 'a2', kind: 'link', label: 'Plain', url: 'http://acme.com' },
          { id: 'a3', kind: 'app', label: 'Data', url: 'DATA:text/html,x' },
        ].map(x => x),
      });
      // handleInboundMessage trusts its caller; the payload readers filter. Check the reader.
      const { normalizeActions } = jest.requireActual('./actions');
      expect(normalizeActions([
        { id: 'a1', kind: 'app', label: 'JS', url: 'javascript:alert(1)' },
        { id: 'a2', kind: 'link', label: 'Plain', url: 'http://acme.com' },
        { id: 'a3', kind: 'app', label: 'Data', url: 'DATA:text/html,x' },
      ])).toBeUndefined();
    });

    it('a newer message retires older buttons', () => {
      (widget as any).handleInboundMessage({ id: 'b10', content: 'Hi', sender: 'bot', actions });
      (widget as any).handleInboundMessage({ id: 'b11', content: 'More', sender: 'bot' });
      expect(buttons().every(b => b.disabled)).toBe(true);
    });

    it('history keeps buttons and only the newest stay active', async () => {
      (widget as any).conversationId = 'conv-123';
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ([
          { Id: 'h1', Sender: 'bot', Content: 'Old', CreatedAt: '2026-01-01T00:00:00Z',
            Actions: [{ Id: 'a1', Kind: 'reply', Label: 'Old one', Text: 'x' }] },
          { Id: 'h2', Sender: 'bot', Content: 'New', CreatedAt: '2026-01-01T00:01:00Z',
            Actions: [{ Id: 'a1', Kind: 'reply', Label: 'New one', Text: 'y' }] },
        ]),
      });
      await (widget as any).loadMessageHistory();
      expect(buttons().map(b => [b.textContent, b.disabled])).toEqual([['Old one', true], ['New one', false]]);
    });
  });

  describe('Message Feedback', () => {
    it('should render thumbs up/down buttons on bot messages', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({ id: 'msg-fb-1', content: 'Bot reply', sender: 'bot' });

      const buttons = getShadowRoot()?.querySelectorAll('.msg-feedback-btn');
      expect(buttons?.length).toBe(2);
    });

    it('should not render feedback buttons on agent or visitor messages', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({ id: 'msg-fb-2', content: 'Agent reply', sender: 'agent' });

      const buttons = getShadowRoot()?.querySelectorAll('.msg-feedback-btn');
      expect(buttons?.length).toBe(0);
    });

    it('should POST the rating to the feedback endpoint when thumbs up is clicked', async () => {
      (widget as any).conversationId = 'conv-123';
      await widget.open();
      await flushPromises();
      (global.fetch as jest.Mock).mockClear();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

      (widget as any).handleInboundMessage({ id: 'msg-fb-3', content: 'Bot reply', sender: 'bot' });
      const upBtn = getShadowRoot()?.querySelector('.msg-feedback-btn') as HTMLButtonElement;
      upBtn.click();
      await flushPromises();

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/conversations/conv-123/messages/msg-fb-3/feedback'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ rating: 'Up' }),
        })
      );
    });

    it('should disable both buttons and mark the clicked one active after rating', async () => {
      (widget as any).conversationId = 'conv-123';
      await widget.open();
      await flushPromises();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

      (widget as any).handleInboundMessage({ id: 'msg-fb-4', content: 'Bot reply', sender: 'bot' });
      const [upBtn, downBtn] = Array.from(
        getShadowRoot()?.querySelectorAll('.msg-feedback-btn') ?? []
      ) as HTMLButtonElement[];

      downBtn.click();
      await flushPromises();

      expect(downBtn.disabled).toBe(true);
      expect(upBtn.disabled).toBe(true);
      expect(downBtn.classList.contains('active')).toBe(true);
      expect(upBtn.classList.contains('active')).toBe(false);
    });

    it('should not send a second rating once a message has already been rated', async () => {
      (widget as any).conversationId = 'conv-123';
      await widget.open();
      await flushPromises();
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

      (widget as any).handleInboundMessage({ id: 'msg-fb-5', content: 'Bot reply', sender: 'bot' });
      const upBtn = getShadowRoot()?.querySelector('.msg-feedback-btn') as HTMLButtonElement;

      upBtn.click();
      await flushPromises();
      const callsAfterFirstClick = (global.fetch as jest.Mock).mock.calls.length;
      upBtn.click(); // disabled, but simulate a stray event anyway
      await flushPromises();

      expect((global.fetch as jest.Mock).mock.calls.length).toBe(callsAfterFirstClick);
    });
  });

  describe('Product cards', () => {
    const rawCards = [
      { id: 'p1', title: 'Ring', price: 100, compareAtPrice: 150, currency: 'EGP', inStock: true,
        imageUrl: 'https://cdn.shopify.com/a.jpg', url: 'https://shop.example.com/p/ring',
        variantId: '123', hasMultipleVariants: false },
      { id: 'p2', title: 'Bad host image', price: 5, currency: 'EGP', inStock: false,
        imageUrl: 'https://evil.example.net/a.jpg', url: 'https://shop.example.com/p/b',
        variantId: '124', hasMultipleVariants: false },
      { id: 'p3', title: 'Script link', price: 5, currency: 'EGP', inStock: true,
        url: 'javascript:alert(1)', variantId: '125', hasMultipleVariants: false },
    ];
    const cards = () => Array.from(getShadowRoot()?.querySelectorAll('.product-card') ?? []);

    it('renders cards from conversation history, dropping malformed ones and foreign images', async () => {
      (widget as any).conversationId = 'conv-123';
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ([{ Id: 'h1', Sender: 'bot', Content: 'Here', CreatedAt: '2026-01-01T00:00:00Z', Products: rawCards }]),
      });
      await (widget as any).loadMessageHistory();
      expect(cards()).toHaveLength(2);
      expect(getShadowRoot()?.querySelectorAll('.product-img')).toHaveLength(1);
      expect(getShadowRoot()?.querySelector('.product-badge')?.textContent).toBe('Out of stock');
    });

    it('renders cards on a live bot message but not on an agent message', () => {
      const { normalizeProducts } = jest.requireActual('./products');
      (widget as any).handleInboundMessage({ id: 'a1', content: 'Hi', sender: 'agent', products: normalizeProducts(rawCards) });
      expect(cards()).toHaveLength(0);
      (widget as any).handleInboundMessage({ id: 'b1', content: 'Hi', sender: 'bot', products: normalizeProducts(rawCards) });
      expect(cards()).toHaveLength(2);
    });

    it('mirrors to RTL with Arabic labels', async () => {
      localStorage.setItem('erghi:locale', 'ar');
      const arWidget = new ErghiWidget(mockConfig);
      await flushPromises();
      const { normalizeProducts } = jest.requireActual('./products');
      (arWidget as any).handleInboundMessage({ id: 'b1', content: 'Hi', sender: 'bot', products: normalizeProducts(rawCards) });
      const shadow = (arWidget as any).shadow as ShadowRoot;
      expect(shadow.querySelector('.root')?.getAttribute('dir')).toBe('rtl');
      expect(shadow.querySelector('.root[dir="rtl"] .msg-products')).not.toBeNull();
      expect(shadow.querySelector('.product-cart')?.textContent).toBe('أضف إلى السلة');
      expect(shadow.querySelector('.msg-products')?.getAttribute('aria-label')).toBe('المنتجات');
      arWidget.destroy();
    });
  });

  describe('Localization & RTL', () => {
    it('should default to LTR for English locale', () => {
      const root = getShadowRoot()?.querySelector('.root');
      expect(root?.getAttribute('dir')).toBe('ltr');
    });

    it('should render RTL layout and Arabic strings when locale is Arabic', async () => {
      localStorage.setItem('erghi:locale', 'ar');
      const arWidget = new ErghiWidget(mockConfig);
      await flushPromises();

      const shadow = (arWidget as any).shadow as ShadowRoot;
      const root = shadow.querySelector('.root');
      expect(root?.getAttribute('dir')).toBe('rtl');
      expect(root?.getAttribute('lang')).toBe('ar');

      const input = shadow.getElementById('cf-input') as HTMLInputElement;
      expect(input.placeholder).toBe('اكتب رسالتك…');

      const messages = shadow.getElementById('cf-messages');
      expect(messages?.textContent).toContain('أهلاً');

      arWidget.destroy();
      localStorage.clear();
    });

    it('uses the configured locale over the stored and page language', async () => {
      localStorage.setItem('erghi:locale', 'en');
      const arWidget = new ErghiWidget({ ...mockConfig, locale: 'ar-EG' });
      await flushPromises();

      const root = (arWidget as any).shadow?.querySelector('.root');
      expect(root?.getAttribute('lang')).toBe('ar');
      expect(root?.getAttribute('dir')).toBe('rtl');
      expect((arWidget as any).buildMetadata().locale).toBe('ar');
      arWidget.destroy();
      localStorage.clear();
    });

    it('detects Dutch from the stored choice, the page language and the browser languages', async () => {
      localStorage.setItem('erghi:locale', 'nl-BE');
      const stored = new ErghiWidget(mockConfig);
      await flushPromises();
      const shadow = (stored as any).shadow as ShadowRoot;
      expect(shadow.querySelector('.root')?.getAttribute('lang')).toBe('nl');
      expect(shadow.querySelector('.root')?.getAttribute('dir')).toBe('ltr');
      expect((shadow.getElementById('cf-input') as HTMLInputElement).placeholder).toBe('Typ een bericht…');
      stored.destroy();
      localStorage.clear();

      document.documentElement.lang = 'nl-NL';
      const page = new ErghiWidget(mockConfig);
      await flushPromises();
      expect((page as any).locale).toBe('nl');
      page.destroy();
      document.documentElement.lang = '';

      const langs = jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['nl-NL', 'en']);
      const browser = new ErghiWidget(mockConfig);
      await flushPromises();
      expect((browser as any).locale).toBe('nl');
      browser.destroy();
      langs.mockRestore();
    });

    it('keeps a three-letter language intact instead of truncating it to another language', () => {
      expect(normalizeLocale('fil-PH')).toBe('fil');
      expect(normalizeLocale('nl_BE')).toBe('nl');
      expect(normalizeLocale('zh-Hant-TW')).toBe('zh');
    });

    it('does not read the admin portal\'s ui-language key from the host page', async () => {
      localStorage.setItem('ui-language', 'ar');
      const w = new ErghiWidget(mockConfig);
      await flushPromises();
      expect((w as any).locale).toBe('en');
      w.destroy();
      localStorage.clear();
    });

    it.each([
      ['ar', 1, 'ستُغلق هذه المحادثة خلال دقيقة واحدة تقريبًا'],
      ['ar', 2, 'ستُغلق هذه المحادثة خلال دقيقتين تقريبًا'],
      ['ar', 3, 'ستُغلق هذه المحادثة خلال 3 دقائق تقريبًا'],
      ['ar', 10, 'ستُغلق هذه المحادثة خلال 10 دقائق تقريبًا'],
      ['ar', 11, 'ستُغلق هذه المحادثة خلال 11 دقيقة تقريبًا'],
      ['en', 1, 'This chat will close in about 1 minute due'],
      ['en', 5, 'This chat will close in about 5 minutes due'],
      ['nl', 1, 'over ongeveer 1 minuut'],
      ['nl', 5, 'over ongeveer 5 minuten'],
    ])('words the inactivity warning for %s with %i minute(s) in the right plural form', async (locale, mins, expected) => {
      const w = new ErghiWidget({ ...mockConfig, locale });
      await flushPromises();
      const text = (w as any).trp('widget.inactivity.warning', 'fallback', mins, { minutes: mins }) as string;
      expect(text).toContain(expected);
      w.destroy();
    });

    it('ignores a configured locale that is not a language tag', async () => {
      const w = new ErghiWidget({ ...mockConfig, locale: '<script>' });
      await flushPromises();
      expect((w as any).locale).toBe('en');
      w.destroy();
    });

    it('should honor an explicit direction override', async () => {
      const rtlWidget = new ErghiWidget({ ...mockConfig, direction: 'rtl' });
      await flushPromises();

      const root = (rtlWidget as any).shadow?.querySelector('.root');
      expect(root?.getAttribute('dir')).toBe('rtl');
      rtlWidget.destroy();
    });

    it('should set dir="auto" on each message for mixed-direction threads', async () => {
      await widget.open();
      await flushPromises();

      (widget as any).handleInboundMessage({
        id: 'msg-rtl',
        content: 'مرحبا بك',
        sender: 'agent',
      });

      const textEl = getShadowRoot()?.querySelector('[data-id="msg-rtl"] .msg-text');
      expect(textEl?.getAttribute('dir')).toBe('auto');
    });

    it('should prefer server translations over bundled strings', async () => {
      localStorage.setItem('erghi:locale', 'ar');
      (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
        if (String(url).includes('/api/v1/i18n/translations')) {
          return { ok: true, json: async () => ({ 'widget.greeting': 'أهلاً من السيرفر' }) };
        }
        return { ok: true, json: async () => ({ id: 'conv-123', messages: [], active: true }) };
      });

      const arWidget = new ErghiWidget(mockConfig);
      await flushPromises();

      const messages = ((arWidget as any).shadow as ShadowRoot).getElementById('cf-messages');
      expect(messages?.textContent).toContain('أهلاً من السيرفر');

      arWidget.destroy();
      localStorage.clear();
    });
  });

  describe('Cleanup', () => {
    it('should remove all DOM elements on destroy', () => {
      widget.destroy();
      expect(document.querySelector('#erghi-widget-root')).toBeNull();
    });

    it('should disconnect SignalR on destroy', async () => {
      await widget.open();
      await flushPromises();

      const realtime = (widget as any).realtime as ConversationRealtimeClient;
      const stopSpy = jest.spyOn(realtime, 'disconnect');

      widget.destroy();
      expect(stopSpy).toHaveBeenCalled();
    });
  });

  describe('escapeHtml', () => {
    // 2026-08-08 security-audit regression guard: every current caller interpolates this
    // into double-quoted HTML attribute positions inside a template-literal innerHTML,
    // sourced from remote i18n translation strings -- an unescaped quote lets the rest of
    // the string inject arbitrary attributes/event handlers on every site embedding this
    // widget. Quotes must be encoded, not just &, <, >.
    it('encodes double quotes', () => {
      expect(escapeHtml('say "hi"')).toBe('say &quot;hi&quot;');
    });

    it('encodes single quotes', () => {
      expect(escapeHtml("say 'hi'")).toBe('say &#39;hi&#39;');
    });

    it('still encodes ampersands and angle brackets', () => {
      expect(escapeHtml('<script>a&b</script>')).toBe('&lt;script&gt;a&amp;b&lt;/script&gt;');
    });

    it('neutralizes an attribute-breakout payload end to end', () => {
      const payload = `" onmouseover="alert(document.cookie)`;
      const escaped = escapeHtml(payload);
      const rendered = document.createElement('div');
      rendered.innerHTML = `<a aria-label="${escaped}">x</a>`;
      const anchor = rendered.querySelector('a')!;
      // The payload must land entirely inside aria-label -- no onmouseover attribute
      // should exist on the parsed element.
      expect(anchor.getAttribute('onmouseover')).toBeNull();
      expect(anchor.getAttribute('aria-label')).toContain('onmouseover=');
    });
  });

  describe('lazy conversation, page context and refusals (QA2 S5)', () => {
    const post = () => (global.fetch as jest.Mock).mock.calls.filter(
      c => String(c[0]).endsWith('/api/conversations') && c[1]?.method === 'POST');
    const say = async (text: string) => {
      const root = getShadowRoot();
      (root?.getElementById('cf-input') as HTMLInputElement).value = text;
      (root?.getElementById('cf-send') as HTMLButtonElement).click();
      await flushPromises();
    };
    const sysText = () => getShadowRoot()?.textContent ?? '';

    it('opening the launcher creates no conversation; the first message creates exactly one', async () => {
      await widget.open();
      await flushPromises();
      expect(post()).toHaveLength(0);
      await say('hi');
      expect(post()).toHaveLength(1);
      await say('again');
      expect(post()).toHaveLength(1);
    });

    it('sends pageUrl and referrer without query strings or fragments', async () => {
      Object.defineProperty(document, 'referrer', { value: 'https://ref.example/path?token=secret#frag', configurable: true });
      await widget.open();
      await say('hi');
      const meta = JSON.parse(String(post()[0][1].body)).metadata;
      expect(meta.referrer).toBe('https://ref.example/path');
      expect(meta.pageUrl).not.toContain('?');
      expect(meta.pageUrl.length).toBeLessThanOrEqual(500);
    });

    it('a refused origin shows the unavailable notice and disables the composer', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 403, json: async () => ({ code: 'origin_not_allowed' }) });
      await widget.open();
      await say('hi');
      expect(sysText()).toContain("Chat isn't available on this website.");
      expect((getShadowRoot()?.getElementById('cf-input') as HTMLInputElement).disabled).toBe(true);
    });

    it('a 429 on send shows the rate-limit text', async () => {
      await widget.open();
      await say('hi');
      (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });
      await say('again');
      expect(sysText()).toContain('too fast');
    });

    it('reads the code from an older server that put it in error, and from the envelope code field', async () => {
      await widget.open();
      await say('hi');
      (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'message_too_long', message: 'Too long.' }) });
      await say('old shape');
      expect(sysText()).toContain('too long');
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false, status: 400,
        json: async () => ({ error: 'Message is too long.', message: 'Message is too long.', code: 'message_too_long' }),
      });
      await say('new shape');
      expect(sysText()).toContain('too long');
    });

    it('a message over 4000 characters is refused locally', async () => {
      await widget.open();
      await (widget as any).sendMessage('x'.repeat(4001));
      expect(post()).toHaveLength(0);
      expect(sysText()).toContain('too long');
    });
  });

  describe('a sent message shows at once', () => {
    type Reply = { ok: boolean; status?: number; json: () => Promise<unknown> };
    const ok = (body: unknown): Reply => ({ ok: true, status: 200, json: async () => body });
    const root = () => getShadowRoot()!;
    const input = () => root().getElementById('cf-input') as HTMLInputElement;
    const enter = (text: string) => {
      input().value = text;
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    };
    const bubbles = () => Array.from(root().querySelectorAll('.msg.visitor .msg-text')).map(e => e.textContent);
    const settle = async () => { for (let i = 0; i < 5; i++) await flushPromises(); };
    const isCreate = (c: unknown[]) => String(c[0]).endsWith('/api/conversations');
    const isSend = (c: unknown[]) => String(c[0]).endsWith('/messages') && (c[1] as RequestInit)?.method === 'POST';
    const calls = (f: (c: unknown[]) => boolean) => (global.fetch as jest.Mock).mock.calls.filter(f);
    let answerCreate: (r: Reply) => void;

    beforeEach(async () => {
      const created = new Promise<Reply>(resolve => { answerCreate = resolve; });
      let n = 0;
      (global.fetch as jest.Mock).mockImplementation(async (...c: unknown[]) => {
        if (isCreate(c)) return created;
        if (isSend(c)) return ok({ id: `srv-${++n}` });
        return ok({ active: true, data: [] });
      });
      widget.open();
      await settle();
    });

    it('shows the first message and clears the input before the conversation exists', async () => {
      enter('hello');
      expect(bubbles()).toEqual(['hello']);
      expect(input().value).toBe('');
      expect(root().querySelector('.msg.visitor')?.classList.contains('sending')).toBe(true);

      answerCreate(ok({ id: 'c1', visitorToken: 't' }));
      await settle();
      expect(root().querySelector('.msg.sending')).toBeNull();
      expect(root().querySelector('.msg.visitor')?.getAttribute('data-id')).toBe('srv-1');
    });

    it('quick messages share one conversation and arrive in order; a double Enter sends once', async () => {
      enter('one');
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      enter('two');
      expect(bubbles()).toEqual(['one', 'two']);

      answerCreate(ok({ id: 'c1', visitorToken: 't' }));
      await settle();
      expect(calls(isCreate)).toHaveLength(1);
      expect(calls(isSend).map(c => JSON.parse(String(c[1].body)).content)).toEqual(['one', 'two']);
      expect(bubbles()).toEqual(['one', 'two']);
    });

    it('does not wait for the host app session values', async () => {
      answerCreate(ok({ id: 'c1', visitorToken: 't' }));
      enter('one');
      await settle();
      (widget as any).secureContextProvider = () => new Promise(() => undefined);
      enter('two');
      expect(bubbles()).toEqual(['one', 'two']);
    });

    it('offers Retry when the conversation cannot be created, and Retry clears the notice', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      enter('hello');
      answerCreate({ ok: false, status: 500, json: async () => ({}) });
      await settle();
      const failed = root().querySelector('.msg.visitor.failed')!;
      expect(failed.classList.contains('sending')).toBe(false);
      expect(root().textContent).toContain('Unable to connect');

      (global.fetch as jest.Mock).mockImplementation(async (...c: unknown[]) =>
        ok(isCreate(c) ? { id: 'c1', visitorToken: 't' } : { id: 'srv-9', active: true, data: [] }));
      (failed.querySelector('.msg-retry-btn') as HTMLButtonElement).click();
      await settle();
      expect(bubbles()).toEqual(['hello']);
      expect(root().querySelector('.msg.failed')).toBeNull();
      expect(root().textContent).not.toContain('Unable to connect');
    });

    it('gives the text back when the pre-chat form turns out to be needed first', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const w = widget as any;
      w.preChat = { ...w.preChat, enabled: true, emailRequired: true };
      w.identityToken = 'expired';
      enter('hello');
      expect(bubbles()).toEqual(['hello']);
      answerCreate({ ok: false, status: 401, json: async () => ({}) });
      await settle();
      expect(bubbles()).toEqual([]);
      expect(input().value).toBe('hello');
    });

    it('keeps the message, after the history, when a saved conversation is still being restored', async () => {
      localStorage.setItem('erghi:session:test-widget-uuid', JSON.stringify({ conversationId: 'old', visitorToken: 't' }));
      let answerHistory!: (r: Reply) => void;
      const history = new Promise<Reply>(resolve => { answerHistory = resolve; });
      (global.fetch as jest.Mock).mockImplementation(async (...c: unknown[]) => {
        if (String(c[0]).includes('/messages?limit')) return history;
        if (isSend(c)) return ok({ id: 'srv-1' });
        return ok({ status: 'active', active: true, data: [] });
      });
      widget.open();
      await settle();
      enter('new question');
      await settle();
      expect(calls(isSend)).toHaveLength(0);

      answerHistory(ok([{ id: 'h1', sender: 'visitor', content: 'old question', createdAt: '2026-01-01T00:00:00Z' }]));
      await settle();
      expect(bubbles()).toEqual(['old question', 'new question']);
      expect(calls(isCreate)).toHaveLength(0);
      expect(String(calls(isSend)[0][0])).toContain('/old/messages');
    });
  });
});
