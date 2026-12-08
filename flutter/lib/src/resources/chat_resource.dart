import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/erghi_config.dart';
import '../exceptions/exceptions.dart';
import '../models/models.dart';
import 'auth_resource.dart';

class ChatResource {
  final ErghiConfig config;
  final http.Client client;
  final AuthResource auth;
  final String? Function()? getVisitorId;

  ChatResource({
    required this.config,
    required this.client,
    required this.auth,
    this.getVisitorId,
  });

  Map<String, String> get _headers {
    final headers = {
      'Content-Type': 'application/json',
    };

    if (config.apiKey != null) {
      headers['X-API-Key'] = config.apiKey!;
    } else if (auth.accessToken != null) {
      headers['Authorization'] = 'Bearer ${auth.accessToken}';
    }

    return headers;
  }

  final Map<String, String> _visitorTokens = {};

  /// Remember a conversation's visitor token ([createConversation] does this itself). Call it to
  /// resume a conversation created earlier, with the `visitorToken` you stored. The token is a
  /// bearer credential: keep it out of logs.
  void setVisitorToken(String conversationId, String visitorToken) =>
      _visitorTokens[conversationId] = visitorToken;

  /// The visitor token held for a conversation, if any.
  String? visitorToken(String conversationId) => _visitorTokens[conversationId];

  /// Forget a conversation's visitor token.
  void clearVisitorToken(String conversationId) => _visitorTokens.remove(conversationId);

  /// A workspace API key (`clientId` + `clientSecret`) uses the key-scoped conversation endpoints,
  /// which need the `chat:read` / `chat:write` scopes. Anything else uses the member endpoints. A
  /// client that holds a conversation's visitor token (it created the conversation) acts as that
  /// visitor and uses the visitor endpoints for it.
  String _baseFor(String? conversationId) {
    final holdsVisitorToken =
        conversationId != null && _visitorTokens.containsKey(conversationId);
    return (config.clientId != null && config.clientSecret != null && !holdsVisitorToken)
        ? '/api/v1/agent/conversations'
        : '/api/conversations';
  }

  /// Request headers, plus `X-Visitor-Token` when the client holds one for the conversation.
  /// Operators (access token or API key) send none and authenticate with their credential.
  Map<String, String> _headersFor(String conversationId) {
    final token = _visitorTokens[conversationId];
    return token == null ? _headers : {..._headers, 'X-Visitor-Token': token};
  }

  /// Get conversation by ID
  Future<Conversation> getConversation(String conversationId) async {
    try {
      final response = await client
          .get(
            Uri.parse('${config.apiUrl}${_baseFor(conversationId)}/$conversationId'),
            headers: _headersFor(conversationId),
          )
          .timeout(config.timeout);

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        return Conversation.fromJson(data);
      } else if (response.statusCode == 404) {
        throw NotFoundException('Conversation not found');
      } else {
        final error = jsonDecode(response.body);
        throw ErghiException(
          error['message'] ?? 'Failed to get conversation',
          statusCode: response.statusCode,
          details: error,
        );
      }
    } catch (e) {
      if (e is ErghiException) rethrow;
      throw NetworkException('Network error: $e');
    }
  }

  /// List the workspace's conversations (agent/API-key auth), newest first.
  Future<PaginatedResponse<Conversation>> listConversations({
    int page = 1,
    int limit = 50,
    String? status,
  }) async {
    try {
      final uri = Uri.parse('${config.apiUrl}${_baseFor(null)}').replace(
        queryParameters: {
          'page': '$page',
          'limit': '$limit',
          if (status != null) 'status': status,
        },
      );
      final response = await client.get(uri, headers: _headers).timeout(config.timeout);

      if (response.statusCode == 200) {
        return PaginatedResponse<Conversation>.fromJson(
          jsonDecode(response.body) as Map<String, dynamic>,
          (json) => Conversation.fromJson(json as Map<String, dynamic>),
        );
      }
      final error = jsonDecode(response.body);
      throw ErghiException(
        error['message'] ?? error['error'] ?? 'Failed to list conversations',
        statusCode: response.statusCode,
        details: error,
      );
    } catch (e) {
      if (e is ErghiException) rethrow;
      throw NetworkException('Network error: $e');
    }
  }

  /// Close a conversation. Operator-only: an access token or API key (`chat:write`).
  Future<void> closeConversation(String conversationId) async {
    try {
      final response = await client
          .post(
            Uri.parse('${config.apiUrl}${_baseFor(null)}/$conversationId/close'),
            headers: _headers,
          )
          .timeout(config.timeout);

      if (response.statusCode == 404) {
        throw NotFoundException('Conversation not found');
      }
      if (response.statusCode >= 300) {
        final error = response.body.isEmpty ? <String, dynamic>{} : jsonDecode(response.body);
        throw ErghiException(
          error['message'] ?? error['error'] ?? 'Failed to close conversation',
          statusCode: response.statusCode,
          details: error,
        );
      }
    } catch (e) {
      if (e is ErghiException) rethrow;
      throw NetworkException('Network error: $e');
    }
  }

  /// Create a new conversation. The response carries the conversation's visitor token; the client
  /// keeps it and sends it as `X-Visitor-Token` on this conversation's later calls ([getConversation],
  /// [sendMessage], [getMessages]). Persist `conversation.visitorToken` to resume the chat later.
  Future<Conversation> createConversation({
    required String widgetId,
    Map<String, dynamic>? metadata,
  }) async {
    try {
      final payload = <String, dynamic>{
        'widgetId': widgetId,
        'metadata': metadata,
      };
      
      final vId = getVisitorId?.call();
      if (vId != null) {
        payload['visitorId'] = vId;
      }

      final response = await client
          .post(
            Uri.parse('${config.apiUrl}/api/conversations'),
            headers: _headers,
            body: jsonEncode(payload),
          )
          .timeout(config.timeout);

      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = jsonDecode(response.body);
        final conversation = Conversation.fromJson(data);
        final token = conversation.visitorToken;
        if (token != null && token.isNotEmpty) {
          _visitorTokens[conversation.id] = token;
        }
        return conversation;
      } else {
        final error = jsonDecode(response.body);
        throw ErghiException(
          error['message'] ?? 'Failed to create conversation',
          statusCode: response.statusCode,
          details: error,
        );
      }
    } catch (e) {
      if (e is ErghiException) rethrow;
      throw NetworkException('Network error: $e');
    }
  }

  /// Get messages for a conversation
  Future<PaginatedResponse<Message>> getMessages(
    String conversationId, {
    int page = 1,
    int limit = 50,
  }) async {
    try {
      final uri = Uri.parse(
        '${config.apiUrl}${_baseFor(conversationId)}/$conversationId/messages',
      ).replace(queryParameters: {
        'page': page.toString(),
        'limit': limit.toString(),
      });

      final response = await client
          .get(uri, headers: _headersFor(conversationId))
          .timeout(config.timeout);

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        return PaginatedResponse.fromJson(
          data,
          (json) => Message.fromJson(json as Map<String, dynamic>),
        );
      } else {
        final error = jsonDecode(response.body);
        throw ErghiException(
          error['message'] ?? 'Failed to get messages',
          statusCode: response.statusCode,
          details: error,
        );
      }
    } catch (e) {
      if (e is ErghiException) rethrow;
      throw NetworkException('Network error: $e');
    }
  }

  /// Send a message. As a visitor (the client created the conversation) the visitor token is sent
  /// automatically; with an API key (`chat:write`) it is sent as an agent reply.
  Future<Message> sendMessage(
    String conversationId,
    SendMessageRequest request,
  ) async {
    try {
      final response = await client
          .post(
            Uri.parse(
              '${config.apiUrl}${_baseFor(conversationId)}/$conversationId/messages',
            ),
            headers: _headersFor(conversationId),
            body: jsonEncode(request.toJson()),
          )
          .timeout(config.timeout);

      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = jsonDecode(response.body);
        return Message.fromJson(data);
      } else {
        final error = jsonDecode(response.body);
        throw ErghiException(
          error['message'] ?? 'Failed to send message',
          statusCode: response.statusCode,
          details: error,
        );
      }
    } catch (e) {
      if (e is ErghiException) rethrow;
      throw NetworkException('Network error: $e');
    }
  }

  /// Mark messages as read. Operator-only: needs a signed-in teammate's access token; an API key
  /// gets 403 (there is no key endpoint for it) and the error is swallowed.
  Future<void> markAsRead(String conversationId) async {
    try {
      await client
          .post(
            Uri.parse(
              '${config.apiUrl}/api/conversations/$conversationId/read',
            ),
            headers: _headers,
          )
          .timeout(config.timeout);
    } catch (e) {
      if (config.debug) {
        print('Failed to mark as read: $e');
      }
    }
  }
}
