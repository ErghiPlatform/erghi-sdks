import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createHmac } from 'crypto';
import { createIdentityToken, generateIdentityHash, verifyWebhookSignature } from './hmac';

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
  // The published Standard Webhooks reference vector (also used in webhooks.test.ts), not this
  // SDK's own signer, so a bug in signWebhook cannot make the verifier agree with itself.
  const secret = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
  const body = '{"test": 2432232314}';
  const ts = 1614265330;
  const headers = {
    'webhook-id': 'msg_p5jXN8AQM9LWM0D4loKWxJek',
    'webhook-timestamp': String(ts),
    'webhook-signature': 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(ts * 1000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts the reference vector', () => {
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
