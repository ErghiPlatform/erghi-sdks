import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ErghiClient } from './client';
import {
  AuthenticationError,
  ErghiApiError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from './errors';
import { ErrorCodes } from './errorCodes';
import { parseErrorEnvelope, STATUS_DEFAULT_CODES } from './envelope';

async function run(status: number, body: unknown, headers: Record<string, string> = {}) {
  const client = new ErghiClient({ apiUrl: 'http://x.test', accessToken: 't' });
  client.getHttpClient().defaults.adapter = async (config) => {
    const response = { data: body, status, statusText: '', headers, config };
    throw Object.assign(new Error('fail'), { isAxiosError: true, response, config });
  };
  return client.getHttpClient().get('/x').catch((e) => e);
}

describe('error envelope', () => {
  it('reads code, message, errors and extras from the new envelope', async () => {
    const err = await run(413, {
      error: 'That file is too large. Attachments can be up to 25 MB.',
      message: 'That file is too large. Attachments can be up to 25 MB.',
      code: 'file_too_large',
      maxBytes: 26214400,
    });
    expect(err).toBeInstanceOf(ErghiApiError);
    expect(err.errorCode).toBe(ErrorCodes.fileTooLarge);
    expect(err.message).toBe('That file is too large. Attachments can be up to 25 MB.');
    expect(err.status).toBe(413);
    expect(err.extras).toEqual({ maxBytes: 26214400 });
  });

  it('exposes field errors of a validation_failed 400', async () => {
    const err = await run(400, {
      error: 'Name is required.',
      message: 'Name is required.',
      code: 'validation_failed',
      errors: { name: ['Name is required.'] },
    });
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.errorCode).toBe(ErrorCodes.validationFailed);
    expect(err.errors).toEqual({ name: ['Name is required.'] });
    expect(err.details).toEqual({ name: ['Name is required.'] });
  });

  it('still reads the old shape where error was the machine code', async () => {
    const err = await run(404, { error: 'site_not_found', message: 'Site not found.' });
    expect(err).toBeInstanceOf(NotFoundError);
    expect(err.errorCode).toBe('site_not_found');
    expect(err.message).toBe('Site not found.');
  });

  it('lower-cases an old upper-case billing code', async () => {
    const err = await run(500, { error: 'UNKNOWN_PROVIDER' });
    expect(err.errorCode).toBe('unknown_provider');
  });

  it('reads ProblemDetails (old validation 400)', async () => {
    const err = await run(400, { title: 'One or more validation errors occurred.', status: 400, errors: { email: ['Invalid'] } });
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toBe('One or more validation errors occurred.');
    expect(err.errors).toEqual({ email: ['Invalid'] });
    expect(err.errorCode).toBe('bad_request');
  });

  it.each(Object.entries(STATUS_DEFAULT_CODES))('falls back to the status default for an empty %s body', async (status, code) => {
    for (const body of ['', undefined, null]) {
      const err = await run(Number(status), body);
      expect(err.errorCode).toBe(code);
      expect(err.statusCode).toBe(Number(status));
      expect(typeof err.message).toBe('string');
    }
  });

  it('survives a non-JSON body', async () => {
    const err = await run(502, '<html>Bad gateway</html>');
    expect(err.errorCode).toBe('bad_gateway');
    expect(err.message).toBe('fail'); // the transport's own message: the body had none
  });

  it('reads retryAfter from the 429 body', async () => {
    const err = await run(429, { error: 'Rate limit exceeded', message: 'Rate limit exceeded', code: 'rate_limited', retryAfter: 17 });
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.retryAfter).toBe(17);
    expect(err.errorCode).toBe('rate_limited');
  });

  it('falls back to the Retry-After header, then to 60', async () => {
    expect((await run(429, { error: 'slow down' }, { 'retry-after': '9' })).retryAfter).toBe(9);
    expect((await run(429, '')).retryAfter).toBe(60);
  });

  it('maps human_name to humanName in extras', () => {
    const env = parseErrorEnvelope(409, { error: 'x', code: 'human_engaged', human_name: 'Sam' });
    expect(env.extras).toEqual({ humanName: 'Sam' });
  });

  it('keeps 401 as AuthenticationError with the code', async () => {
    const err = await run(401, { error: 'Could not resolve account.', message: 'Could not resolve account.', code: 'unauthorized' });
    expect(err).toBeInstanceOf(AuthenticationError);
    expect(err.errorCode).toBe('unauthorized');
  });
});

describe('OAuth token endpoint error shape (RFC 6749)', () => {
  const oauth = { error: 'invalid_client', error_description: 'Invalid client credentials.', message: 'Invalid client credentials.', code: 'invalid_client' };

  it('parses error as the OAuth code and error_description as the message', () => {
    const env = parseErrorEnvelope(401, oauth);
    expect(env.code).toBe('invalid_client');
    expect(env.message).toBe('Invalid client credentials.');
    expect(env.extras).toEqual({});
  });

  it('parses a token error that has only error and error_description', () => {
    const env = parseErrorEnvelope(400, { error: 'unsupported_grant_type', error_description: "Only 'client_credentials' grant type is supported." });
    expect(env.code).toBe('unsupported_grant_type');
    expect(env.message).toBe("Only 'client_credentials' grant type is supported.");
  });

  it('authenticate() throws AuthenticationError carrying the OAuth code', async () => {
    const { default: axios } = await import('axios');
    const post = axios.post;
    axios.post = (async () => {
      throw Object.assign(new Error('fail'), { response: { status: 401, data: oauth, headers: {} } });
    }) as typeof axios.post;
    try {
      const client = new ErghiClient({ apiUrl: 'http://x.test', clientId: 'a', clientSecret: 'b' });
      const err = await client.authenticate().catch((e) => e);
      expect(err).toBeInstanceOf(AuthenticationError);
      expect(err.errorCode).toBe('invalid_client');
      expect(err.message).toBe('Invalid client credentials.');
    } finally {
      axios.post = post;
    }
  });
});

describe('error code constants', () => {
  const spec = JSON.parse(readFileSync(path.join(__dirname, '..', '..', 'scripts', 'error-codes.json'), 'utf8')) as {
    statusDefaults: Record<string, string>;
    codes: Record<string, string>;
  };

  it('matches scripts/error-codes.json (run node scripts/generate-error-codes.mjs after changing it)', () => {
    expect(Object.values(ErrorCodes).sort()).toEqual(Object.values(spec.codes).sort());
  });

  it('knows every status default code', () => {
    expect(STATUS_DEFAULT_CODES).toEqual(Object.fromEntries(Object.entries(spec.statusDefaults).map(([k, v]) => [Number(k), v])));
    for (const code of Object.values(STATUS_DEFAULT_CODES)) expect(Object.values(ErrorCodes)).toContain(code);
  });
});
