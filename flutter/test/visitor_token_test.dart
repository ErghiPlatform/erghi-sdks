import 'dart:convert';

import 'package:erghi_sdk/erghi_sdk.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart' as http_testing;

const _conversation = {
  'id': 'c-1',
  'workspaceId': 'w-1',
  'widgetId': 'wd-1',
  'visitorId': 'v-1',
  'assignedAgentId': null,
  'status': 'Open',
  'channel': 'web_widget',
  'startedAt': '2026-12-08T10:00:00Z',
  'closedAt': null,
  'metadata': null,
  'visitorToken': 'vt-secret',
};
const _message = {
  'id': 'm-1',
  'conversationId': 'c-1',
  'sender': 'visitor',
  'senderId': null,
  'type': 'Text',
  'content': 'hi',
  'attachments': null,
  'createdAt': '2026-12-08T10:00:00Z',
  'readAt': null,
  'isAI': false,
  'aiModel': null,
};

void main() {
  late List<http.Request> seen;

  http.Client stub() => http_testing.MockClient((request) async {
        if (request.url.path == '/api/v1/auth/token') {
          return http.Response(jsonEncode({'access_token': 'tok'}), 200);
        }
        seen.add(request);
        final path = request.url.path;
        Object body;
        if (path.endsWith('/messages')) {
          body = request.method == 'GET'
              ? {'data': [_message], 'total': 1, 'page': 1, 'limit': 50, 'totalPages': 1}
              : _message;
        } else if (path.endsWith('/conversations') && request.method == 'GET') {
          body = {'data': [_conversation], 'total': 1, 'page': 1, 'limit': 50, 'totalPages': 1};
        } else {
          body = _conversation;
        }
        return http.Response(jsonEncode(body), 200);
      });

  ErghiClient make({String? clientId, String? clientSecret}) {
    seen = [];
    return ErghiClient(
      config: ErghiConfig(
        apiUrl: 'https://erghi.test',
        wsUrl: 'wss://erghi.test',
        clientId: clientId,
        clientSecret: clientSecret,
      ),
      httpClient: stub(),
    );
  }

  test('a visitor client sends X-Visitor-Token on every conversation call', () async {
    final client = make();
    final conversation = await client.chat.createConversation(widgetId: 'wd-1');
    expect(conversation.visitorToken, 'vt-secret');
    expect(seen[0].headers.containsKey('X-Visitor-Token'), isFalse);

    await client.chat.sendMessage('c-1', const SendMessageRequest(content: 'hello'));
    await client.chat.getMessages('c-1');
    await client.chat.getConversation('c-1');

    for (final request in seen.skip(1)) {
      expect(request.headers['X-Visitor-Token'], 'vt-secret', reason: '${request.url}');
      expect(request.url.path, startsWith('/api/conversations/c-1'));
      expect(request.headers.containsKey('Authorization'), isFalse);
    }
  });

  test('a stored token can be restored to resume a conversation', () async {
    final client = make();
    client.chat.setVisitorToken('c-1', 'stored-earlier');
    await client.chat.getMessages('c-1');
    await client.chat.getMessages('c-2');
    expect(seen[0].headers['X-Visitor-Token'], 'stored-earlier');
    expect(seen[1].headers.containsKey('X-Visitor-Token'), isFalse);
    client.chat.clearVisitorToken('c-1');
    expect(client.chat.visitorToken('c-1'), isNull);
  });

  test('operators send no visitor token and use the key endpoints', () async {
    final client = make(clientId: 'cid', clientSecret: 's');
    await client.chat.sendMessage('c-1', const SendMessageRequest(content: 'agent reply'));
    expect(seen.single.url.path, '/api/v1/agent/conversations/c-1/messages');
    expect(seen.single.headers.containsKey('X-Visitor-Token'), isFalse);
  });

  test('the visitor token is not written by toJson', () async {
    final client = make();
    final conversation = await client.chat.createConversation(widgetId: 'wd-1');
    expect(conversation.toJson().containsKey('visitorToken'), isFalse);
  });

  test('the first call with a client id and secret signs in and carries the token', () async {
    final client = make(clientId: 'cid', clientSecret: 's');
    await client.chat.listConversations();
    expect(seen.single.headers['Authorization'], 'Bearer tok');
  });
}
