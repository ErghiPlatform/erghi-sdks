import { describe, it, expect, vi } from 'vitest';
import { KnowledgeResource, WebhooksResource } from './platform';
import type { ErghiClient } from '../client';

function make() {
  const http = {
    get: vi.fn().mockResolvedValue({ data: [] }),
    post: vi.fn().mockResolvedValue({ data: { id: 'x', secret: 'whsec_abc' } }),
  };
  const client = { getHttpClient: () => http } as unknown as ErghiClient;
  return { http, kb: new KnowledgeResource(client), hooks: new WebhooksResource(client) };
}

describe('knowledge and webhooks', () => {
  it('ingests and searches on the real routes', async () => {
    const { http, kb } = make();
    await kb.addDocument({ title: 't', content: 'c' });
    expect(http.post).toHaveBeenCalledWith('/api/v1/rag/documents/ingest', { title: 't', content: 'c' });
    await kb.search('refund');
    expect(http.get).toHaveBeenCalledWith('/api/v1/rag/search', { params: { query: 'refund' } });
  });
  it('creates a webhook and returns the one-time secret', async () => {
    const { http, hooks } = make();
    const w = await hooks.create({ url: 'https://x.test/h', eventTypes: ['conversation.created'] });
    expect(http.post).toHaveBeenCalledWith('/api/v1/webhooks', { url: 'https://x.test/h', eventTypes: ['conversation.created'] });
    expect(w.secret).toBe('whsec_abc');
  });
});
