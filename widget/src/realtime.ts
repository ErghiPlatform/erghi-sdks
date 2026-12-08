import * as signalR from '@microsoft/signalr';
import { ChatAction, normalizeActions } from './actions';
import { normalizeProducts, ProductCard } from './products';

export type RealtimeMessageSource = {
  url: string | null;
  title: string | null;
};

export type RealtimeMessage = {
  id: string;
  content: string;
  sender: string;
  createdAt?: string;
  isAI?: boolean;
  sources?: RealtimeMessageSource[];
  /** Buttons under an AI reply, already checked by the server. */
  actions?: ChatAction[];
  /** Shopify product cards under an AI reply, already re-checked. */
  products?: ProductCard[];
  /** "campaign" for a proactive widget message the server stored. */
  source?: string | null;
  /** Display name of the teammate who wrote an agent message, when the payload carries it. */
  senderName?: string;
};

export type RealtimeHandlers = {
  onMessage: (message: RealtimeMessage) => void;
  /** The conversation ended. `surveyUrl` is the satisfaction-survey link, when the server sends one
   * in the event (https only; anything else is dropped). */
  onClosed?: (payload: { surveyUrl?: string }) => void;
  onStateChange?: (connected: boolean) => void;
  onEscalated?: (payload: { queuePosition: number }) => void;
  onAssigned?: (payload: { agentName: string }) => void;
  onInactivityWarning?: (payload: { secondsUntilClose: number }) => void;
  /** An AI tool call needed the host app's session context (setSecureContext) and it was
   * missing or rejected; the widget asks secureContextProvider for fresh values. */
  onContextRequired?: () => void;
  /** The server started (true) or finished (false) generating an AI reply for this turn. */
  onAssistantTyping?: (isTyping: boolean) => void;
  /** Part of a reply that is still being written (reply engine streaming). Append `delta` to the
   * draft named `draftId`; the final message arrives as MessageReceived and replaces it. */
  onDraft?: (payload: { draftId: string; delta: string }) => void;
  /** The draft is finished. `messageIds` are the messages that replaced it (already sent as
   * MessageReceived), or empty when the stream produced no message. */
  onDraftEnd?: (payload: { draftId: string; messageIds: string[] }) => void;
};

export class ConversationRealtimeClient {
  private hub: signalR.HubConnection | null = null;
  private handlers: RealtimeHandlers | null = null;

  async connect(
    apiUrl: string,
    conversationId: string,
    visitorToken: string | null,
    handlers: RealtimeHandlers
  ): Promise<void> {
    this.handlers = handlers;
    await this.disconnect();

    // The hub has no workspace_id claim to authorize an anonymous connection against, so it
    // gates on this per-conversation token instead (Erghi.Conversation's VisitorChatHub) --
    // a missing/invalid token gets the connection aborted server-side.
    let hubUrl = `${apiUrl.replace(/\/$/, '')}/hubs/visitor?conversationId=${encodeURIComponent(conversationId)}`;
    if (visitorToken) {
      hubUrl += `&visitorToken=${encodeURIComponent(visitorToken)}`;
    }
    this.hub = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        // REQUIRED -- do not remove. @microsoft/signalr defaults withCredentials to `true`
        // (HttpConnection.js: `options.withCredentials === undefined ? true : ...`), making the
        // negotiate/connect handshake a credentials:'include' request that requires
        // `Access-Control-Allow-Credentials: true` on the response. The gateway's
        // PublicWidgetPolicy reflects any origin (customer sites can't be allowlisted ahead of
        // time) and deliberately withholds that header, since combining it with reflect-any-
        // origin is a CORS hole.
        //
        // The visitor here is authorized by the ?visitorToken= query param above, not by any
        // cookie or session, so there is nothing to send -- setting this to false keeps the
        // handshake to credentials:'same-origin', which needs no ACAC header.
        withCredentials: false,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      // At the default (Information) the client logs the full WebSocket URL, visitorToken
      // included, to the console of every site that embeds the widget. Warning still reports
      // failed connections and reconnects.
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    this.hub.on('MessageReceived', (raw: Record<string, unknown>) => {
      const message = normalizeMessage(raw);
      if (message) handlers.onMessage(message);
    });

    this.hub.on('ConversationClosed', (raw?: Record<string, unknown>) =>
      handlers.onClosed?.({ surveyUrl: httpsUrl(raw?.['surveyUrl'] ?? raw?.['SurveyUrl']) }));

    this.hub.on('ConversationEscalated', (raw: Record<string, unknown>) => {
      handlers.onEscalated?.({
        queuePosition: Number(raw['queuePosition'] ?? 0),
      });
    });

    this.hub.on('ConversationAssigned', (raw: Record<string, unknown>) => {
      handlers.onAssigned?.({
        agentName: String(raw['agentName'] ?? raw['AgentName'] ?? ''),
      });
    });

    this.hub.on('ContextRequired', () => handlers.onContextRequired?.());

    this.hub.on('AssistantTyping', (raw: Record<string, unknown>) => {
      handlers.onAssistantTyping?.(Boolean(raw?.['isTyping'] ?? raw?.['IsTyping']));
    });

    // A draft for another conversation is never shown: the hub group is per conversation, but a
    // reconnect after a session switch must not leak an old stream into the new thread.
    const isOtherConversation = (raw: Record<string, unknown>): boolean => {
      const id = raw?.['conversationId'] ?? raw?.['ConversationId'];
      return typeof id === 'string' && id !== '' && id.toLowerCase() !== conversationId.toLowerCase();
    };

    this.hub.on('MessageDraft', (raw: Record<string, unknown>) => {
      if (!raw || isOtherConversation(raw)) return;
      const draftId = raw['draftId'] ?? raw['DraftId'];
      const delta = raw['delta'] ?? raw['Delta'];
      if (typeof draftId !== 'string' || !draftId || typeof delta !== 'string' || !delta) return;
      handlers.onDraft?.({ draftId, delta });
    });

    this.hub.on('MessageDraftEnd', (raw: Record<string, unknown>) => {
      if (!raw || isOtherConversation(raw)) return;
      const draftId = raw['draftId'] ?? raw['DraftId'];
      if (typeof draftId !== 'string' || !draftId) return;
      const ids = raw['messageIds'] ?? raw['MessageIds'];
      const messageIds = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
      handlers.onDraftEnd?.({ draftId, messageIds });
    });

    this.hub.on('ConversationInactivityWarning', (raw: Record<string, unknown>) => {
      handlers.onInactivityWarning?.({
        secondsUntilClose: Number(raw['secondsUntilClose'] ?? 0),
      });
    });

    this.hub.onreconnecting(() => handlers.onStateChange?.(false));
    this.hub.onreconnected(() => handlers.onStateChange?.(true));
    this.hub.onclose(() => handlers.onStateChange?.(false));

    await this.hub.start();
    handlers.onStateChange?.(true);
  }

  async ping(conversationId: string): Promise<void> {
    if (this.hub?.state === signalR.HubConnectionState.Connected) {
      await this.hub.invoke('Ping', conversationId);
    }
  }

  isConnected(): boolean {
    return this.hub?.state === signalR.HubConnectionState.Connected;
  }

  async disconnect(): Promise<void> {
    if (!this.hub) return;
    try {
      await this.hub.stop();
    } catch {
      // ignore teardown errors
    }
    this.hub = null;
    this.handlers?.onStateChange?.(false);
  }
}

/** Hosts a satisfaction-survey link may point to. */
const SURVEY_HOSTS = ['app.erghi.ai'];

/** The value as a survey-link URL string, or undefined: https only, host app.erghi.ai, no
 * userinfo, path under /csat/. Anything else the server (or an attacker) sends is dropped. */
export function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  try {
    const u = new URL(text);
    if (u.protocol !== 'https:' || u.username || u.password) return undefined;
    if (!SURVEY_HOSTS.includes(u.hostname.toLowerCase()) || u.port) return undefined;
    if (!u.pathname.startsWith('/csat/')) return undefined;
    if (/^https:\/\/[^/?#]*@/i.test(text)) return undefined;
    return u.href;
  } catch {
    return undefined;
  }
}

function normalizeSources(raw: unknown): RealtimeMessageSource[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const sources = raw
    .map((s): RealtimeMessageSource | null => {
      if (!s || typeof s !== 'object') return null;
      const rec = s as Record<string, unknown>;
      const url = rec['url'] ?? rec['Url'];
      const title = rec['title'] ?? rec['Title'];
      return typeof url === 'string' && url
        ? { url, title: typeof title === 'string' ? title : null }
        : null;
    })
    .filter((s): s is RealtimeMessageSource => s !== null);
  return sources.length > 0 ? sources : undefined;
}

/** The agent's display name on a message payload, or undefined. senderId is never needed (the
 * visitor surface may send it as null) and is not read. */
export function agentDisplayName(raw: Record<string, unknown>): string | undefined {
  for (const key of ['senderName', 'SenderName', 'agentName', 'AgentName', 'senderDisplayName']) {
    const v = raw[key];
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 80);
  }
  return undefined;
}

function normalizeMessage(raw: Record<string, unknown>): RealtimeMessage | null {
  const id = String(raw['id'] ?? raw['Id'] ?? '');
  const content = String(raw['content'] ?? raw['Content'] ?? '');
  const sender = String(raw['sender'] ?? raw['Sender'] ?? 'bot');
  if (!id || !content) return null;
  return {
    id,
    content,
    sender,
    createdAt: String(raw['createdAt'] ?? raw['CreatedAt'] ?? ''),
    isAI: Boolean(raw['isAI'] ?? raw['IsAI'] ?? false),
    sources: normalizeSources(raw['sources'] ?? raw['Sources']),
    actions: normalizeActions(raw['actions'] ?? raw['Actions']),
    products: normalizeProducts(raw['products'] ?? raw['Products']),
    source: typeof (raw['source'] ?? raw['Source']) === 'string' ? String(raw['source'] ?? raw['Source']) : null,
    senderName: agentDisplayName(raw),
  };
}
