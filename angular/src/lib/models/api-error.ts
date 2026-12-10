/**
 * Parser for the platform's error envelope (`docs/API_CONVENTIONS.md` in the Erghi repo):
 *
 *   { error: <sentence>, message: <same>, code: <snake_case>, errors?: {field: [msgs]}, ...camelCase extras }
 *
 * It also reads the shapes production still serves before the envelope ships: `{ error: '<code>', message }`,
 * `{ error: '<sentence>' }`, ProblemDetails (`title` / `detail`), GoTrue (`msg` / `error_description`), an
 * upper-case billing code and an empty body. The OAuth token endpoint (`POST /api/v1/auth/token`) keeps RFC 6749:
 * `error` is the OAuth code, with `error_description`; `code` carries the same value.
 */

/** The code an error with no (or an unreadable) body gets, by HTTP status. */
export const STATUS_DEFAULT_CODES: Readonly<Record<number, string>> = {
  400: 'bad_request',
  401: 'unauthorized',
  402: 'payment_required',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'unprocessable_entity',
  429: 'rate_limited',
  500: 'internal_error',
  502: 'bad_gateway',
  503: 'service_unavailable',
};

export interface ParsedApiError {
  /** Machine code to branch on. Never empty: falls back to the status default. */
  code: string;
  /** Sentence safe to show to a user. */
  message: string;
  /** Per-field messages of a `validation_failed` (or ProblemDetails) response. */
  errors?: Record<string, string[]>;
  /** Seconds to wait (`retryAfter` in the body, else the `Retry-After` header). */
  retryAfter?: number;
  /** Every other top-level field (`limit`, `maxBytes`, `requiredScope`, `correlationId`, `humanName`, ...). */
  extras: Record<string, unknown>;
}

const MACHINE_LOWER = /^[a-z][a-z0-9_]*$/;
const MACHINE_UPPER = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/;
const KNOWN_KEYS = new Set(['error', 'message', 'code', 'errors', 'error_description', 'retryAfter']);

/** The code for a status with no body: the table above, else `bad_request` (4xx) or `internal_error`. */
export function defaultCodeForStatus(status: number): string {
  return STATUS_DEFAULT_CODES[status] ?? (status >= 500 ? 'internal_error' : 'bad_request');
}

function headerValue(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined;
  const bag = headers as { get?: (n: string) => unknown } & Record<string, unknown>;
  if (typeof bag.get === 'function') {
    const viaGet = bag.get(name);
    if (viaGet != null) return String(viaGet);
  }
  for (const key of Object.keys(bag)) {
    if (key.toLowerCase() === name.toLowerCase() && bag[key] != null) return String(bag[key]);
  }
  return undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function toFieldErrors(value: unknown): Record<string, string[]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(value as Record<string, unknown>)) {
    if (Array.isArray(messages)) out[field] = messages.filter((m): m is string => typeof m === 'string');
    else if (typeof messages === 'string') out[field] = [messages];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Reads an error body of any known shape. Never throws; `body` may be undefined, a string, or a parsed object. */
export function parseApiErrorBody(status: number, body: unknown, headers?: unknown): ParsedApiError {
  let data: Record<string, unknown> | undefined;
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
    } catch {
      /* not JSON: keep the status default */
    }
  } else if (body && typeof body === 'object' && !Array.isArray(body)) {
    data = body as Record<string, unknown>;
  }

  const bodyMessage = str(data?.message);
  const bodyError = str(data?.error);
  const description = str(data?.error_description);

  // Old shapes carry the code in `error`: `{ error: 'site_not_found', message: 'Site not found.' }`, an upper-case
  // billing code (`UNKNOWN_PROVIDER`), and the OAuth token endpoint (`error` is the OAuth code).
  let code = str(data?.code);
  if (!code && bodyError && (MACHINE_LOWER.test(bodyError) || MACHINE_UPPER.test(bodyError))) code = bodyError;
  code = code?.toLowerCase();
  if (!code || !MACHINE_LOWER.test(code)) code = defaultCodeForStatus(status);

  const message =
    description ??
    bodyMessage ??
    bodyError ??
    str(data?.detail) ??
    str(data?.title) ??
    str(data?.msg) ??
    `HTTP ${status}`;

  const extras: Record<string, unknown> = {};
  if (data) {
    for (const [key, value] of Object.entries(data)) {
      if (KNOWN_KEYS.has(key)) continue;
      // The reply-engine errors used `human_name` before the envelope; they say `humanName` now.
      extras[key === 'human_name' && !('humanName' in data) ? 'humanName' : key] = value;
    }
  }

  const bodyRetry = typeof data?.retryAfter === 'number' ? data.retryAfter : undefined;
  const headerRetry = Number.parseInt(headerValue(headers, 'retry-after') ?? '', 10);
  const retryAfter = bodyRetry ?? (Number.isFinite(headerRetry) ? headerRetry : undefined);

  return { code, message, errors: toFieldErrors(data?.errors), retryAfter, extras };
}

/**
 * Reads an Angular `HttpErrorResponse` (or anything shaped like one: `status`, `error`, `headers`) into the platform's
 * error envelope. Branch on `.code` (see `ErrorCodes`), show `.message`. `status` 0 (network failure) gets
 * `service_unavailable`.
 */
export function parseApiError(err: unknown): ParsedApiError & { status: number } {
  const e = (err ?? {}) as { status?: unknown; error?: unknown; headers?: unknown; message?: unknown };
  const status = typeof e.status === 'number' ? e.status : 0;
  const parsed = parseApiErrorBody(status === 0 ? 503 : status, e.error, e.headers);
  if (parsed.message.startsWith('HTTP ') && typeof e.message === 'string' && e.message) {
    parsed.message = e.message;
  }
  return { ...parsed, status };
}
