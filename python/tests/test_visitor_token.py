"""The visitor token: kept from conversation creation and sent as X-Visitor-Token."""

from __future__ import annotations

from typing import Any, List, Tuple

import httpx
import pytest

from erghi.client import ErghiClient
from erghi.errors import ErghiError
from erghi.types import Conversation, ConversationPage, Message, MessagePage

CONVERSATION = {
    "id": "c-1",
    "workspaceId": "w-1",
    "widgetId": "wd-1",
    "visitorId": "v-1",
    "assignedAgentId": None,
    "status": "Open",
    "channel": "web_widget",
    "startedAt": "2026-12-08T10:00:00Z",
    "closedAt": None,
    "metadata": None,
    "visitorToken": "vt-secret",
}
MESSAGE = {
    "id": "m-1",
    "conversationId": "c-1",
    "sender": "visitor",
    "senderId": None,
    "type": "Text",
    "content": "hi",
    "attachments": None,
    "createdAt": "2026-12-08T10:00:00Z",
    "readAt": None,
    "isAI": False,
    "aiModel": None,
}
PAGE = {"total": 1, "page": 1, "limit": 50, "totalPages": 1}


def make_client(
    client_id: str | None = None, secret: str | None = None
) -> Tuple[ErghiClient, List[httpx.Request]]:
    seen: List[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/api/v1/auth/token":
            return httpx.Response(200, json={"access_token": "tok", "token_type": "Bearer"})
        seen.append(request)
        body: Any
        if path.endswith("/messages") and request.method == "GET":
            body = {**PAGE, "data": [MESSAGE]}
        elif path.endswith("/messages"):
            body = MESSAGE
        elif request.method == "GET" and path.rstrip("/").endswith("conversations"):
            body = {**PAGE, "data": [CONVERSATION]}
        else:
            body = CONVERSATION
        return httpx.Response(200, json=body)

    client = ErghiClient(api_url="http://erghi.test", client_id=client_id, client_secret=secret)
    client._http_client = httpx.AsyncClient(
        base_url="http://erghi.test", transport=httpx.MockTransport(handler)
    )
    return client, seen


@pytest.mark.asyncio
async def test_visitor_chat_sends_the_token_on_every_conversation_call() -> None:
    client, seen = make_client()
    conversation = await client.chat.create_conversation("wd-1")
    assert conversation.visitor_token == "vt-secret"
    assert "X-Visitor-Token" not in seen[0].headers  # nothing to send before it exists

    await client.chat.send_message("c-1", "hello")
    await client.chat.get_messages("c-1")
    await client.chat.get_conversation("c-1")

    for request in seen[1:]:
        assert request.headers["X-Visitor-Token"] == "vt-secret", request.url
        assert request.url.path.startswith("/api/conversations/c-1")
        assert "Authorization" not in request.headers


@pytest.mark.asyncio
async def test_a_token_is_kept_per_conversation_and_resumable() -> None:
    client, seen = make_client()
    client.set_visitor_token("c-1", "stored-earlier")
    await client.chat.get_messages("c-1")
    await client.chat.get_messages("c-2")
    assert seen[0].headers["X-Visitor-Token"] == "stored-earlier"
    assert "X-Visitor-Token" not in seen[1].headers
    client.clear_visitor_token("c-1")
    assert client.get_visitor_token("c-1") is None


@pytest.mark.asyncio
async def test_operators_send_no_visitor_token() -> None:
    client, seen = make_client("cid", "secret")
    await client.chat.send_message("c-1", "agent reply")
    assert seen[0].url.path == "/api/v1/agent/conversations/c-1/messages"
    assert "X-Visitor-Token" not in seen[0].headers


@pytest.mark.asyncio
async def test_a_key_client_that_created_the_conversation_acts_as_its_visitor() -> None:
    client, seen = make_client("cid", "secret")
    await client.chat.create_conversation("wd-1")
    await client.chat.get_messages("c-1")
    assert seen[1].url.path == "/api/conversations/c-1/messages"
    assert seen[1].headers["X-Visitor-Token"] == "vt-secret"


@pytest.mark.asyncio
async def test_lists_return_typed_models_and_keep_dict_access() -> None:
    client, _ = make_client("cid", "secret")
    page = await client.chat.list_conversations()
    assert isinstance(page, ConversationPage)
    assert isinstance(page.data[0], Conversation)
    assert page.data[0].workspace_id == "w-1"
    assert page.data[0]["workspaceId"] == "w-1"  # old raw-dict style still works
    assert page.data[0].get("id") == "c-1"

    messages = await client.chat.get_messages("c-1")
    assert isinstance(messages, MessagePage)
    assert isinstance(messages.data[0], Message)
    assert messages.data[0].is_ai is False


@pytest.mark.asyncio
async def test_visitor_token_is_not_in_repr() -> None:
    client, _ = make_client()
    conversation = await client.chat.create_conversation("wd-1")
    assert "vt-secret" not in repr(conversation)


@pytest.mark.asyncio
async def test_contacts_use_the_key_endpoints_with_an_api_key() -> None:
    seen: List[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/auth/token":
            return httpx.Response(200, json={"access_token": "tok", "token_type": "Bearer"})
        seen.append(request)
        return httpx.Response(
            200, json={"items": [], "total": 0, "page": 1, "pageSize": 25}
        )

    client = ErghiClient(api_url="http://erghi.test", client_id="cid", client_secret="s")
    client._http_client = httpx.AsyncClient(
        base_url="http://erghi.test", transport=httpx.MockTransport(handler)
    )
    await client.contacts.list(search="ann")
    assert seen[0].url.path == "/api/v1/agent/contacts"
    with pytest.raises(ErghiError):
        await client.contacts.list(blocked=True)


@pytest.mark.asyncio
async def test_contacts_use_the_member_endpoints_with_a_token() -> None:
    seen: List[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(
            200, json={"items": [], "total": 0, "page": 1, "pageSize": 25}
        )

    client = ErghiClient(api_url="http://erghi.test", access_token="jwt")
    client._http_client = httpx.AsyncClient(
        base_url="http://erghi.test", transport=httpx.MockTransport(handler)
    )
    await client.contacts.list(blocked=True)
    assert seen[0].url.path == "/api/v1/contacts"


@pytest.mark.asyncio
async def test_inbox_labels_and_notes_use_the_key_endpoints_with_an_api_key() -> None:
    seen: List[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/auth/token":
            return httpx.Response(200, json={"access_token": "tok", "token_type": "Bearer"})
        seen.append(request)
        return httpx.Response(200, json=[])

    client = ErghiClient(api_url="http://erghi.test", client_id="cid", client_secret="s")
    client._http_client = httpx.AsyncClient(
        base_url="http://erghi.test", transport=httpx.MockTransport(handler)
    )
    await client.inbox.get_conversation_labels("c-1")
    await client.inbox.add_conversation_label("c-1", "l-1")
    await client.inbox.list_notes("c-1")
    assert [r.url.path for r in seen] == [
        "/api/v1/agent/conversations/c-1/labels",
        "/api/v1/agent/conversations/c-1/labels/l-1",
        "/api/v1/agent/conversations/c-1/notes",
    ]
