import 'dart:convert';

/// Code an error with no (or an unreadable) body gets, by HTTP status.
const Map<int, String> erghiStatusDefaultCodes = {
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

/// The code for a status with no body: the table above, else `bad_request` (4xx) or `internal_error`.
String erghiDefaultCodeForStatus(int status) =>
    erghiStatusDefaultCodes[status] ?? (status >= 500 ? 'internal_error' : 'bad_request');

final RegExp _machineLower = RegExp(r'^[a-z][a-z0-9_]*$');
final RegExp _machineUpper = RegExp(r'^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$');
const Set<String> _knownKeys = {'error', 'message', 'code', 'errors', 'error_description', 'retryAfter'};

/// A parsed error response. The platform's envelope is
/// `{ error: <sentence>, message: <same>, code: <snake_case>, errors?: {field: [msgs]}, ...camelCase extras }`.
/// This also reads the shapes production still serves before the envelope ships: `{ error: '<code>', message }`,
/// `{ error: '<sentence>' }`, ProblemDetails (`title` / `detail`), GoTrue (`msg` / `error_description`), an
/// upper-case billing code, and an empty or non-JSON body. The OAuth token endpoint keeps RFC 6749: `error` is
/// the OAuth code and `error_description` the message.
class ErghiErrorEnvelope {
  /// Machine code to branch on. Never empty: falls back to the status default.
  final String code;

  /// Sentence safe to show to a user.
  final String message;

  /// Per-field messages of a `validation_failed` (or ProblemDetails) response.
  final Map<String, List<String>>? errors;

  /// Seconds to wait (`retryAfter` in the body, else the `Retry-After` header).
  final int? retryAfter;

  /// Every other top-level field (`limit`, `maxBytes`, `requiredScope`, `correlationId`, `humanName`, ...).
  final Map<String, dynamic> extras;

  /// The decoded body, when it was a JSON object.
  final Map<String, dynamic>? body;

  const ErghiErrorEnvelope({
    required this.code,
    required this.message,
    this.errors,
    this.retryAfter,
    this.extras = const {},
    this.body,
  });

  /// Reads an error response of any known shape. Never throws. [fallbackMessage] is used when the body has no
  /// message of its own (an empty 401, say).
  factory ErghiErrorEnvelope.parse(int status, String? rawBody,
      {Map<String, String>? headers, String? fallbackMessage}) {
    Map<String, dynamic>? data;
    if (rawBody != null && rawBody.trim().isNotEmpty) {
      try {
        final decoded = jsonDecode(rawBody);
        if (decoded is Map) data = Map<String, dynamic>.from(decoded);
      } catch (_) {
        // Not JSON: keep the status default.
      }
    }

    String? str(Object? v) => v is String && v.trim().isNotEmpty ? v : null;
    final bodyError = str(data?['error']);
    var code = str(data?['code']);
    if (code == null && bodyError != null && (_machineLower.hasMatch(bodyError) || _machineUpper.hasMatch(bodyError))) {
      code = bodyError;
    }
    code = code?.toLowerCase();
    if (code == null || !_machineLower.hasMatch(code)) code = erghiDefaultCodeForStatus(status);

    final message = str(data?['error_description']) ??
        str(data?['message']) ??
        bodyError ??
        str(data?['detail']) ??
        str(data?['title']) ??
        str(data?['msg']) ??
        fallbackMessage ??
        'Request failed ($status)';

    Map<String, List<String>>? errors;
    final rawErrors = data?['errors'];
    if (rawErrors is Map) {
      final out = <String, List<String>>{};
      rawErrors.forEach((field, messages) {
        if (messages is List) {
          out['$field'] = messages.whereType<String>().toList();
        } else if (messages is String) {
          out['$field'] = [messages];
        }
      });
      if (out.isNotEmpty) errors = out;
    }

    final extras = <String, dynamic>{};
    if (data != null) {
      data.forEach((key, value) {
        if (_knownKeys.contains(key)) return;
        // The reply-engine errors used `human_name` before the envelope; they say `humanName` now.
        extras[key == 'human_name' && !data!.containsKey('humanName') ? 'humanName' : key] = value;
      });
    }

    int? retryAfter;
    final bodyRetry = data?['retryAfter'];
    if (bodyRetry is num) {
      retryAfter = bodyRetry.toInt();
    } else if (headers != null) {
      for (final entry in headers.entries) {
        if (entry.key.toLowerCase() == 'retry-after') retryAfter = int.tryParse(entry.value.trim());
      }
    }

    return ErghiErrorEnvelope(
        code: code, message: message, errors: errors, retryAfter: retryAfter, extras: extras, body: data);
  }
}

/// Base exception for Erghi SDK
class ErghiException implements Exception {
  final String message;
  final int? statusCode;
  final dynamic details;

  /// Machine code from the error envelope (see [ErghiErrorCodes]). Null for errors raised inside the SDK.
  final String? code;

  /// Per-field messages of a `validation_failed` response.
  final Map<String, List<String>>? errors;

  /// Extra fields the server sent with the error (`limit`, `maxBytes`, `humanName`, ...).
  final Map<String, dynamic> extras;

  /// Seconds to wait before retrying, on a 429.
  final int? retryAfter;

  ErghiException(this.message,
      {this.statusCode,
      this.details,
      this.code,
      this.errors,
      this.extras = const {},
      this.retryAfter});

  /// Same as [statusCode].
  int? get status => statusCode;

  /// Builds the right exception for an HTTP error response: 401 [AuthenticationException], 400/422
  /// [ValidationException], 404 [NotFoundException], anything else a plain [ErghiException]. Reads the
  /// envelope and every older shape; an empty body gets [fallbackMessage] and the status default code.
  factory ErghiException.fromResponse(int statusCode, String? body,
      {Map<String, String>? headers, String? fallbackMessage}) {
    final env = ErghiErrorEnvelope.parse(statusCode, body, headers: headers, fallbackMessage: fallbackMessage);
    return env.toException(statusCode);
  }

  @override
  String toString() {
    if (statusCode != null) {
      return 'ErghiException($statusCode): $message';
    }
    return 'ErghiException: $message';
  }
}

extension on ErghiErrorEnvelope {
  ErghiException toException(int status) {
    if (status == 401) {
      return AuthenticationException(message,
          statusCode: status, details: body, code: code, errors: errors, extras: extras, retryAfter: retryAfter);
    }
    if (status == 400 || status == 422) {
      return ValidationException(message,
          statusCode: status, details: body, code: code, errors: errors, extras: extras, retryAfter: retryAfter);
    }
    if (status == 404) {
      return NotFoundException(message,
          statusCode: status, details: body, code: code, errors: errors, extras: extras, retryAfter: retryAfter);
    }
    return ErghiException(message,
        statusCode: status, details: body, code: code, errors: errors, extras: extras, retryAfter: retryAfter);
  }
}

/// Authentication error
class AuthenticationException extends ErghiException {
  AuthenticationException(String message,
      {int? statusCode,
      dynamic details,
      String? code,
      Map<String, List<String>>? errors,
      Map<String, dynamic> extras = const {},
      int? retryAfter})
      : super(message,
            statusCode: statusCode,
            details: details,
            code: code,
            errors: errors,
            extras: extras,
            retryAfter: retryAfter);
}

/// Network error
class NetworkException extends ErghiException {
  NetworkException(String message,
      {int? statusCode,
      dynamic details,
      String? code,
      Map<String, List<String>>? errors,
      Map<String, dynamic> extras = const {},
      int? retryAfter})
      : super(message,
            statusCode: statusCode,
            details: details,
            code: code,
            errors: errors,
            extras: extras,
            retryAfter: retryAfter);
}

/// Validation error
class ValidationException extends ErghiException {
  ValidationException(String message,
      {int? statusCode,
      dynamic details,
      String? code,
      Map<String, List<String>>? errors,
      Map<String, dynamic> extras = const {},
      int? retryAfter})
      : super(message,
            statusCode: statusCode,
            details: details,
            code: code,
            errors: errors,
            extras: extras,
            retryAfter: retryAfter);
}

/// Resource not found error
class NotFoundException extends ErghiException {
  NotFoundException(String message,
      {int? statusCode,
      dynamic details,
      String? code,
      Map<String, List<String>>? errors,
      Map<String, dynamic> extras = const {},
      int? retryAfter})
      : super(message,
            statusCode: statusCode ?? 404,
            details: details,
            code: code,
            errors: errors,
            extras: extras,
            retryAfter: retryAfter);
}

/// WebSocket error
class WebSocketException extends ErghiException {
  WebSocketException(String message, {dynamic details})
      : super(message, details: details);
}

/// The real-time hub rejected an invocation (a SignalR Completion message with an error) --
/// for example ConversationOwnershipHubFilter denying JoinConversation/SendMessage/etc. for a
/// conversation outside the caller's own workspace.
class HubException extends ErghiException {
  HubException(String message) : super(message);
}
