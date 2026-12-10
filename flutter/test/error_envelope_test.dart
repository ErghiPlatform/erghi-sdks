import 'dart:convert';
import 'dart:io';

import 'package:erghi_sdk/erghi_sdk.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart' as http_testing;

void main() {
  ErghiConfig config() => ErghiConfig(
      apiUrl: 'https://erghi.test', wsUrl: 'wss://erghi.test', apiKey: 'k', clientId: 'id', clientSecret: 'secret');

  WorkspaceHttp workspace(int status, String body, {Map<String, String> headers = const {}}) {
    final client = http_testing.MockClient((_) async => http.Response(body, status, headers: headers));
    final c = config();
    return WorkspaceHttp(config: c, client: client, auth: AuthResource(config: c, client: client));
  }

  Future<ErghiException> fail(int status, String body, {Map<String, String> headers = const {}}) async {
    try {
      await workspace(status, body, headers: headers).send('GET', '/x');
    } on ErghiException catch (e) {
      return e;
    }
    fail_("expected an ErghiException");
  }

  group('envelope', () {
    test('exposes code, message, status, field errors and extras', () async {
      const sentence = 'That file is too large. Attachments can be up to 25 MB.';
      final e = await fail(413,
          jsonEncode({'error': sentence, 'message': sentence, 'code': 'file_too_large', 'maxBytes': 26214400}));
      expect(e.code, ErghiErrorCodes.fileTooLarge);
      expect(e.message, sentence);
      expect(e.status, 413);
      expect(e.extras['maxBytes'], 26214400);
    });

    test('validation_failed carries field errors', () async {
      final e = await fail(
          400,
          jsonEncode({
            'error': 'Name is required.',
            'message': 'Name is required.',
            'code': 'validation_failed',
            'errors': {
              'name': ['Name is required.']
            }
          }));
      expect(e, isA<ValidationException>());
      expect(e.code, ErghiErrorCodes.validationFailed);
      expect(e.errors, {
        'name': ['Name is required.']
      });
    });

    test('old shape where error is the code still works', () async {
      final e = await fail(404, jsonEncode({'error': 'site_not_found', 'message': 'Site not found.'}));
      expect(e, isA<NotFoundException>());
      expect(e.code, 'site_not_found');
      expect(e.message, 'Site not found.');
    });

    test('an old upper-case billing code is lowercased', () async {
      expect((await fail(500, jsonEncode({'error': 'UNKNOWN_PROVIDER'}))).code, 'unknown_provider');
    });

    test('ProblemDetails is read', () async {
      final e = await fail(
          400,
          jsonEncode({
            'title': 'One or more validation errors occurred.',
            'errors': {
              'email': ['Invalid']
            }
          }));
      expect(e.message, 'One or more validation errors occurred.');
      expect(e.errors, {
        'email': ['Invalid']
      });
      expect(e.code, 'bad_request');
    });

    test('an empty or non-JSON body gets the status default code', () async {
      for (final entry in erghiStatusDefaultCodes.entries) {
        for (final body in ['', '<html>x</html>']) {
          final e = await fail(entry.key, body);
          expect(e.code, entry.value, reason: 'status ${entry.key}');
          expect(e.statusCode, entry.key);
          expect(e.message, isNotEmpty);
        }
      }
    });

    test('429 reads retryAfter from the body, then the Retry-After header', () async {
      final fromBody = await fail(
          429, jsonEncode({'error': 'Rate limit exceeded', 'code': 'rate_limited', 'retryAfter': 17}));
      expect(fromBody.retryAfter, 17);
      expect(fromBody.code, ErghiErrorCodes.rateLimited);
      final fromHeader = await fail(429, jsonEncode({'error': 'slow'}), headers: {'retry-after': '9'});
      expect(fromHeader.retryAfter, 9);
    });

    test('reply-engine human_name is exposed as humanName', () {
      final env = ErghiErrorEnvelope.parse(
          409, jsonEncode({'error': 'Sam is handling this.', 'code': 'human_engaged', 'human_name': 'Sam'}));
      expect(env.extras['humanName'], 'Sam');
    });
  });

  group('OAuth token endpoint', () {
    test('authenticate() keeps the OAuth code and reads error_description', () async {
      final client = http_testing.MockClient((_) async => http.Response(
          jsonEncode({
            'error': 'invalid_client',
            'error_description': 'Invalid client credentials.',
            'message': 'Invalid client credentials.',
            'code': 'invalid_client'
          }),
          401));
      final auth = AuthResource(config: config(), client: client);
      try {
        await auth.authenticate();
        fail_('expected AuthenticationException');
      } on AuthenticationException catch (e) {
        expect(e.code, 'invalid_client');
        expect(e.message, 'Invalid client credentials.');
        expect(e.statusCode, 401);
      }
    });

    test('authenticate() survives an old empty 401 body (used to throw FormatException)', () async {
      final client = http_testing.MockClient((_) async => http.Response('', 401));
      final auth = AuthResource(config: config(), client: client);
      try {
        await auth.authenticate();
        fail_('expected AuthenticationException');
      } on AuthenticationException catch (e) {
        expect(e.code, 'unauthorized');
        expect(e.message, isNotEmpty);
      }
    });
  });

  test('ErghiErrorCodes matches scripts/error-codes.json', () {
    final file = File('../scripts/error-codes.json');
    final spec = jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
    final expected = (spec['codes'] as Map<String, dynamic>).values.cast<String>().toList()..sort();
    final actual = ErghiErrorCodes.all.toList()..sort();
    expect(actual, expected);
    final defaults = spec['statusDefaults'] as Map<String, dynamic>;
    defaults.forEach((status, code) => expect(erghiStatusDefaultCodes[int.parse(status)], code));
  });
}

Never fail_(String message) => throw TestFailure(message);
