/**
 * Custom error classes for Erghi SDK
 */

import { parseErrorEnvelope, type ErrorEnvelope } from './envelope';

export class ErghiError extends Error {
  /**
   * The platform's machine code from the response body (`file_too_large`, `plan_required`, ...), or the status
   * default (`unauthorized`, `not_found`, ...) when the body had none. Compare it with `ErrorCodes`. Unset on errors the
   * SDK raises itself (network, hub, argument checks), which use `code`.
   */
  public errorCode?: string;
  /** Per-field messages of a `validation_failed` response. */
  public errors?: Record<string, string[]>;
  /** Other top-level fields of the error body (`limit`, `maxBytes`, `requiredScope`, `correlationId`, ...). */
  public extras?: Record<string, unknown>;

  constructor(
    message: string,
    /** SDK-level category (`AUTH_ERROR`, `NOT_FOUND`, `API_ERROR`, ...). Branch on `errorCode` for the platform's code. */
    public readonly code: string,
    public readonly statusCode?: number,
    public readonly details?: any
  ) {
    super(message);
    this.name = 'ErghiError';
    Object.setPrototypeOf(this, ErghiError.prototype);
  }

  /** Alias of `statusCode`. */
  get status(): number | undefined {
    return this.statusCode;
  }
}

/** Copies a parsed envelope onto an error (`errorCode`, `errors`, `extras`). Returns the same error. */
export function applyEnvelope<T extends ErghiError>(error: T, envelope: ErrorEnvelope): T {
  error.errorCode = envelope.code;
  if (envelope.errors) error.errors = envelope.errors;
  error.extras = envelope.extras;
  return error;
}

export class AuthenticationError extends ErghiError {
  constructor(message: string = 'Authentication failed', details?: any) {
    super(message, 'AUTH_ERROR', 401, details);
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

export class ValidationError extends ErghiError {
  constructor(message: string = 'Validation failed', details?: any) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

export class RateLimitError extends ErghiError {
  constructor(
    message: string = 'Rate limit exceeded',
    public readonly retryAfter?: number
  ) {
    super(message, 'RATE_LIMIT_ERROR', 429);
    this.name = 'RateLimitError';
    Object.setPrototypeOf(this, RateLimitError.prototype);
  }
}

export class NetworkError extends ErghiError {
  constructor(message: string = 'Network request failed', details?: any) {
    super(message, 'NETWORK_ERROR', undefined, details);
    this.name = 'NetworkError';
    Object.setPrototypeOf(this, NetworkError.prototype);
  }
}

export class NotFoundError extends ErghiError {
  constructor(message: string = 'Resource not found') {
    super(message, 'NOT_FOUND', 404);
    this.name = 'NotFoundError';
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}

/**
 * The platform refused a call with a machine-readable code, e.g. 409 `turn_closed`,
 * `turn_superseded`, `human_engaged`, `handoff_unavailable` or 403 `configure_ai_required`.
 * `code` stays `'API_ERROR'`; the platform's code is `errorCode` (also set on every other error that came from
 * a response) and its close reason, when it gives one, is `reason`.
 */
export class ErghiApiError extends ErghiError {
  constructor(
    message: string,
    statusCode: number,
    details?: any,
    errorCode?: string,
    public readonly reason?: string
  ) {
    super(message, 'API_ERROR', statusCode, details);
    this.errorCode = errorCode;
    this.name = 'ErghiApiError';
    Object.setPrototypeOf(this, ErghiApiError.prototype);
  }
}

/**
 * The AuthenticationError for a failed sign-in call (`POST /api/v1/auth/token`, visitor identity). The token endpoint
 * keeps the RFC 6749 shape: `errorCode` is the OAuth code (`invalid_client`, `invalid_scope`, ...) and the message is
 * its `error_description`.
 */
export function authenticationErrorFrom(error: any, fallback: string): AuthenticationError {
  const response = error?.response;
  if (!response) return new AuthenticationError(fallback);
  const envelope = parseErrorEnvelope(response.status, response.data, response.headers);
  const err = new AuthenticationError(envelope.message === `HTTP ${response.status}` ? fallback : envelope.message);
  return applyEnvelope(err, envelope);
}
