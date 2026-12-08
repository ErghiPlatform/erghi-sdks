import { describe, it, expect } from 'vitest';
import { createHmac } from 'crypto';
import { createIdentityToken, generateIdentityHash, verifyWebhookSignature } from './hmac';
import { signWebhook } from './webhooks';

const SECRET = 'whsec_testSecretKey1234567890abcdef';

describe('generateIdentityHash', () => {
  it('returns a 64-character lowercase hex string', () => {
    const hash = generateIdentityHash('visitor-123', SECRET);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic - same inputs produce same output', () => {
    const a = generateIdentityHash('visitor-abc', SECRET);
    const b = generateIdentityHash('visitor-abc', SECRET);
    expect(a).toBe(b);
  });

  it('differs for different visitor IDs', () => {
    const a = generateIdentityHash('visitor-1', SECRET);
    const b = generateIdentityHash('visitor-2', SECRET);
    expect(a).not.toBe(b);
  });

  it('differs for different secrets', () => {
    const a = generateIdentityHash('visitor-1', 'secret-A');
    const b = generateIdentityHash('visitor-1', 'secret-B');
    expect(a).not.toBe(b);
  });
});

describe('verifyWebhookSignature', () => {
  it('verifies a correct signature', () => {
    const payload = 'test-payload';
    const hash = generateIdentityHash(payload, SECRET);
    expect(verifyWebhookSignature(payload, hash, SECRET)).toBe(true);
  });

  it('rejects a wrong signature', () => {
    expect(verifyWebhookSignature('payload', 'wrongsig', SECRET)).toBe(false);
  });

  it('rejects a tampered payload', () => {
    const hash = generateIdentityHash('original', SECRET);
    expect(verifyWebhookSignature('tampered', hash, SECRET)).toBe(false);
  });
});

describe('verifyWebhookSignature with real delivery headers', () => {
  const secret = 'whsec_' + Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
  const body = '{"type":"conversation.closed"}';
  const ts = Math.floor(Date.now() / 1000);
  const headers = {
    'webhook-id': 'evt_1',
    'webhook-timestamp': String(ts),
    'webhook-signature': signWebhook(secret, 'evt_1', ts, body),
  };

  it('accepts what the server signs', () => {
    expect(verifyWebhookSignature(body, headers, secret)).toBe(true);
  });

  it('rejects a changed body or the wrong secret', () => {
    expect(verifyWebhookSignature(body + ' ', headers, secret)).toBe(false);
    const other = 'whsec_' + Buffer.from('ffffffffffffffffffffffffffffffff').toString('base64');
    expect(verifyWebhookSignature(body, headers, other)).toBe(false);
  });

  it('rejects the old X-Erghi-Signature header, which the server never sends', () => {
    expect(verifyWebhookSignature(body, { 'x-erghi-signature': 'abc' }, secret)).toBe(false);
  });
});

describe('createIdentityToken', () => {
  const secret = 'whsec_widgetSecret123';
  it('signs an HS256 JWT keyed with the whole secret string, whsec_ prefix included', () => {
    const now = 1_800_000_000;
    const jwt = createIdentityToken('user-7', secret, { now, claims: { plan: 'pro' } });
    const [h, b, s] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(b, 'base64url').toString())).toEqual({ plan: 'pro', sub: 'user-7', iat: now, exp: now + 3600 });
    expect(s).toBe(createHmac('sha256', secret).update(`${h}.${b}`).digest('base64url'));
  });

  it('refuses a lifetime the server would reject', () => {
    expect(() => createIdentityToken('u', secret, { expiresInSeconds: 90000 })).toThrow();
    expect(() => createIdentityToken('', secret)).toThrow();
  });
});
