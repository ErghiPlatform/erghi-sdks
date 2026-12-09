import { ErghiClient } from '../client';
import type {
  CreateWebhookRequest,
  KnowledgeDocumentInput,
  KnowledgeSearchResult,
  WebhookEndpoint,
} from '../types';

/**
 * Knowledge base: add documents the assistant answers from, and test what it would find.
 * Needs a signed-in user with `configure_ai`, or an API key with the `configure_ai` scope.
 */
export class KnowledgeResource {
  constructor(private client: ErghiClient) {}

  private get http() {
    return this.client.getHttpClient();
  }

  /** Ingests a text document (POST /api/v1/rag/documents/ingest). Embedding runs in the background. */
  async addDocument(doc: KnowledgeDocumentInput): Promise<Record<string, unknown>> {
    return (await this.http.post('/api/v1/rag/documents/ingest', doc)).data;
  }

  /** Searches the knowledge base (GET /api/v1/rag/search?query=). */
  async search(query: string): Promise<KnowledgeSearchResult> {
    return (await this.http.get('/api/v1/rag/search', { params: { query } })).data;
  }

  /** Lists documents (GET /api/v1/rag/documents). */
  async listDocuments(): Promise<unknown> {
    return (await this.http.get('/api/v1/rag/documents')).data;
  }
}

/** Outgoing webhook endpoints. Verify deliveries with `verifyWebhookSignature`. */
export class WebhooksResource {
  constructor(private client: ErghiClient) {}

  private get http() {
    return this.client.getHttpClient();
  }

  /** Creates an endpoint. The response carries the `whsec_` signing secret once; store it. */
  async create(req: CreateWebhookRequest): Promise<WebhookEndpoint> {
    return (await this.http.post<WebhookEndpoint>('/api/v1/webhooks', req)).data;
  }

  async list(): Promise<WebhookEndpoint[]> {
    return (await this.http.get<WebhookEndpoint[]>('/api/v1/webhooks')).data;
  }

  /** The event type names an endpoint can subscribe to. */
  async eventTypes(): Promise<unknown> {
    return (await this.http.get('/api/v1/webhooks/event-types')).data;
  }
}
