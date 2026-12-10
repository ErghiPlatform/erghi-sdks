import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ErrorCodes } from './error-codes';
import { parseApiError, parseApiErrorBody, STATUS_DEFAULT_CODES } from './api-error';
import * as fs from 'fs';
import * as path from 'path';

describe('parseApiError', () => {
  it('reads the envelope: code, message, status, field errors and extras', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { error: 'Name is required.', message: 'Name is required.', code: 'validation_failed', errors: { name: ['Name is required.'] }, limit: 3 },
    });
    const parsed = parseApiError(err);
    expect(parsed.code).toBe(ErrorCodes.validationFailed);
    expect(parsed.message).toBe('Name is required.');
    expect(parsed.status).toBe(400);
    expect(parsed.errors).toEqual({ name: ['Name is required.'] });
    expect(parsed.extras).toEqual({ limit: 3 });
  });

  it('reads the old shape where error is the code', () => {
    const parsed = parseApiErrorBody(404, { error: 'site_not_found', message: 'Site not found.' });
    expect(parsed.code).toBe('site_not_found');
    expect(parsed.message).toBe('Site not found.');
  });

  it('lowercases an old upper-case billing code', () => {
    expect(parseApiErrorBody(500, { error: 'UNKNOWN_PROVIDER' }).code).toBe('unknown_provider');
  });

  it('reads ProblemDetails', () => {
    const parsed = parseApiErrorBody(400, { title: 'One or more validation errors occurred.', errors: { email: ['Invalid'] } });
    expect(parsed.message).toBe('One or more validation errors occurred.');
    expect(parsed.errors).toEqual({ email: ['Invalid'] });
    expect(parsed.code).toBe('bad_request');
  });

  it.each(Object.entries(STATUS_DEFAULT_CODES))('an empty %s body gets the status default %s', (status, code) => {
    for (const body of [null, undefined, '', '<html>x</html>']) {
      const err = new HttpErrorResponse({ status: Number(status), error: body });
      expect(parseApiError(err).code).toBe(code);
    }
  });

  it('takes retryAfter from the body, then the Retry-After header', () => {
    expect(parseApiErrorBody(429, { error: 'x', code: 'rate_limited', retryAfter: 17 }).retryAfter).toBe(17);
    const err = new HttpErrorResponse({ status: 429, error: { error: 'slow' }, headers: new HttpHeaders({ 'Retry-After': '9' }) });
    expect(parseApiError(err).retryAfter).toBe(9);
  });

  it('keeps the OAuth token error shape: error is the OAuth code, error_description the message', () => {
    const parsed = parseApiErrorBody(401, { error: 'invalid_client', error_description: 'Invalid client credentials.', message: 'Invalid client credentials.', code: 'invalid_client' });
    expect(parsed.code).toBe('invalid_client');
    expect(parsed.message).toBe('Invalid client credentials.');
    expect(parsed.extras).toEqual({});
  });

  it('maps a network failure (status 0) to service_unavailable', () => {
    const parsed = parseApiError(new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }));
    expect(parsed.code).toBe('service_unavailable');
    expect(parsed.status).toBe(0);
  });

  it('renames human_name to humanName', () => {
    expect(parseApiErrorBody(409, { error: 'x', code: 'human_engaged', human_name: 'Sam' }).extras).toEqual({ humanName: 'Sam' });
  });

  it('ErrorCodes matches scripts/error-codes.json', () => {
    const spec = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../scripts/error-codes.json'), 'utf8'));
    const expected = Object.values(spec.codes as Record<string, string>).sort();
    expect(Object.values(ErrorCodes).sort()).toEqual(expected);
  });
});
