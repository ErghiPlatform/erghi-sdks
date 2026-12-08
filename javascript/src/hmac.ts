/**
 * HMAC utilities for server-side visitor identity verification and webhook
 * signature validation.
 *
 * These are stateless module-level helpers — they do not require an
 * `ErghiClient` instance. Only call them from your backend; never ship your
 * widget secret key or webhook secret to the browser.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import { isValidWebhook } from './webhooks';

/**
 * Generates an HMAC-SHA256 hex digest of the visitorId using the widgetSecretKey.
 *
 * @deprecated Superseded by signed identity tokens ({@link createIdentityToken}); the hash still works for GUID
 * visitor ids. Prefer a signed JWT and pass it as the widget's `identityToken`.
 *
 * Call this from your backend when a user is logged in and you want to pass
 * their identity to the Erghi widget securely.
 *
 * @param visitorId - Your system's user/visitor identifier (e.g. a UUID or user ID)
 * @param secretKey - The `whsec_...` secret key from the Erghi Admin Portal
 * @returns Lowercase hex-encoded HMAC-SHA256 digest (64 characters)
 *
 * @example
 * ```ts
 * // On your server:
 * const hash = generateIdentityHash(currentUser.id, process.env.ERGHI_WIDGET_SECRET!);
 * // Pass `hash` and `currentUser.id` to your frontend for use with the widget
 * ```
 */
export function generateIdentityHash(visitorId: string, secretKey: string): string {
  if (!visitorId || !secretKey) {
    throw new Error('visitorId and secretKey are required');
  }

  return createHmac('sha256', secretKey).update(visitorId, 'utf8').digest('hex');
}

/** Options for {@link createIdentityToken}. */
export interface IdentityTokenOptions {
  /** Lifetime in seconds. Default 3600. The server rejects a token that expires more than 24 hours ahead. */
  expiresInSeconds?: number;
  /** Extra claims; they become `{{identity.<name>}}` in integration bindings and action policies. */
  claims?: Record<string, string | number | boolean>;
  /** Current time in Unix seconds; for tests. */
  now?: number;
}

const b64url = (v: Buffer | string): string => Buffer.from(v).toString('base64url');

/**
 * Signs the JWT identity token the widget (`identityToken`) and `chat.createConversation` accept.
 *
 * HS256, claims `sub` (your user's id), `iat` and `exp`. The key is the widget identity secret
 * from the Erghi dashboard used as the WHOLE string, exactly as shown, including its `whsec_`
 * prefix (it is not base64-decoded). Call this from your backend only.
 */
export function createIdentityToken(subject: string, secret: string, options: IdentityTokenOptions = {}): string {
  if (!subject || !secret) throw new Error('subject and secret are required');
  const ttl = options.expiresInSeconds ?? 3600;
  if (!(ttl > 0) || ttl > 24 * 3600) throw new Error('expiresInSeconds must be between 1 and 86400');
  const iat = Math.floor(options.now ?? Date.now() / 1000);
  const payload = { ...(options.claims ?? {}), sub: subject, iat, exp: iat + Math.floor(ttl) };
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', Buffer.from(secret, 'utf8')).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

type WebhookHeaders = Parameters<typeof isValidWebhook>[1];

/**
 * Verifies an incoming Erghi webhook delivery and returns `true` or `false`.
 *
 * Erghi signs deliveries the Standard Webhooks way: headers `webhook-id`, `webhook-timestamp`
 * and `webhook-signature`, the signature being HMAC-SHA256 of `{id}.{timestamp}.{rawBody}` keyed
 * with the base64 bytes after the `whsec_` prefix. Pass the request headers:
 *
 * ```ts
 * verifyWebhookSignature(rawBody, req.headers, process.env.ERGHI_WEBHOOK_SECRET!)
 * ```
 *
 * Use {@link verifyWebhook} (throws a typed reason) or `isValidWebhook` for the same check with
 * more control. Always verify against the RAW body.
 *
 * @deprecated Passing a signature STRING (the old `X-Erghi-Signature` form, HMAC of the body
 * alone) still runs the old check, but the server never sends that header, so it cannot verify a
 * real delivery. Pass the headers object instead.
 */
export function verifyWebhookSignature(payload: string, headers: WebhookHeaders, secret: string): boolean;
export function verifyWebhookSignature(payload: string, signature: string, secret: string): boolean;
export function verifyWebhookSignature(payload: string, signatureOrHeaders: string | WebhookHeaders, secret: string): boolean {
  if (!payload || !signatureOrHeaders || !secret) return false;
  if (typeof signatureOrHeaders !== 'string') {
    try {
      return isValidWebhook(secret, signatureOrHeaders, payload);
    } catch {
      return false;
    }
  }
  try {
    const expected = generateIdentityHash(payload, secret);
    const expectedBuffer = Buffer.from(expected, 'utf8');
    const signatureBuffer = Buffer.from(signatureOrHeaders.toLowerCase(), 'utf8');
    if (expectedBuffer.length !== signatureBuffer.length) return false;
    return timingSafeEqual(expectedBuffer, signatureBuffer);
  } catch {
    return false;
  }
}
