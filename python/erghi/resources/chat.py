"""Chat resource"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from ..errors import ErghiError
from ..types import (
    Conversation,
    ConversationPage,
    Message,
    MessagePage,
    PaginationParams,
)

if TYPE_CHECKING:
    from ..client import ErghiClient


class ChatResource:
    """Chat resource"""

    def __init__(self, client: ErghiClient) -> None:
        self.client = client

    def _base_for(self, conversation_id: str | None = None) -> str:
        """Conversation endpoints for this credential.

        A workspace API key (``client_id`` + ``client_secret``) uses the key-scoped endpoints, which
        need the ``chat:read`` / ``chat:write`` scopes. A signed-in teammate's token uses the
        member endpoints. A client that holds the visitor token of a conversation (it created the
        conversation) acts as that visitor, so it uses the visitor endpoints for it.
        """
        has_key = bool(self.client.client_id and self.client.client_secret)
        if has_key and not (conversation_id and self.client.get_visitor_token(conversation_id)):
            return "/api/v1/agent/conversations"
        return "/api/conversations"

    @property
    def _base(self) -> str:
        return self._base_for()

    def _visitor_headers(self, conversation_id: str) -> dict[str, str]:
        """``X-Visitor-Token`` for this conversation when the client holds one.

        Operators (access token or API key) send none and authenticate with their credential.
        """
        token = self.client.get_visitor_token(conversation_id)
        return {"X-Visitor-Token": token} if token else {}

    async def get_conversation(self, conversation_id: str) -> Conversation:
        """Get conversation by ID"""
        response = await self.client.request(
            "GET",
            f"{self._base_for(conversation_id)}/{conversation_id}",
            headers=self._visitor_headers(conversation_id),
        )
        return Conversation.model_validate(response.json())

    async def list_conversations(
        self,
        params: PaginationParams | None = None,
    ) -> ConversationPage:
        """List conversations (operator call: an API key needs ``chat:read``)"""
        query_params = params.model_dump(exclude_none=True) if params else {}

        response = await self.client.request(
            "GET",
            self._base,
            params=query_params,
        )
        return ConversationPage.model_validate(response.json())

    async def create_widget(
        self,
        name: str,
        slug: str,
        *,
        allowed_domains: list[str] | None = None,
        configuration: dict | None = None,
    ) -> dict:
        """Create a widget (POST /api/widgets). ``allowed_domains`` lists the origins
        allowed to embed it, e.g. ``["https://shop.example.com"]``; omit for any site."""
        config = dict(configuration or {})
        if allowed_domains is not None:
            config["allowedDomains"] = allowed_domains
        body: dict = {"name": name, "slug": slug}
        if config:
            body["configuration"] = config
        response = await self.client.request("POST", "/api/widgets", json=body)
        return dict(response.json())

    async def create_conversation(
        self,
        widget_id: str,
        metadata: dict[str, Any] | None = None,
        *,
        identity_token: str | None = None,
    ) -> Conversation:
        """Create a new conversation.

        ``identity_token`` is the JWT from ``create_identity_token`` (signed on your server); it
        marks the visitor as a verified user.

        The response carries the conversation's visitor token. The client keeps it and sends it as
        ``X-Visitor-Token`` on this conversation's later calls (``get_conversation``,
        ``send_message``, ``get_messages``), so a visitor client needs no extra step. Persist
        ``conversation.visitor_token`` yourself to resume the chat later, and hand it back with
        ``client.set_visitor_token(conversation_id, token)``.
        """
        payload = {"widgetId": widget_id, "metadata": metadata}
        if getattr(self.client, "visitor_id", None):
            payload["visitorId"] = self.client.visitor_id
        if identity_token:
            payload["identityToken"] = identity_token

        response = await self.client.request(
            "POST",
            "/api/conversations",
            json=payload,
        )
        conversation = Conversation.model_validate(response.json())
        if conversation.visitor_token:
            self.client.set_visitor_token(conversation.id, conversation.visitor_token)
        return conversation

    async def close_conversation(self, conversation_id: str) -> None:
        """Close conversation. Operator-only: an access token or API key (``chat:write``)."""
        await self.client.request(
            "POST",
            f"{self._base}/{conversation_id}/close",
        )

    async def send_message(
        self,
        conversation_id: str,
        content: str,
        message_type: str = "text",
        attachments: list[Any] | None = None,
    ) -> Message:
        """Send a message.

        As a visitor (the client created the conversation) the conversation's visitor token is sent
        automatically. With an API key (``chat:write``) it is sent as an agent reply.
        """
        base = self._base_for(conversation_id)
        if attachments and base != "/api/conversations":
            raise ErghiError(
                "Attachments cannot be sent with an API key; use a signed-in teammate's token",
                "ATTACHMENTS_NOT_SUPPORTED_FOR_API_KEYS",
            )
        if attachments:
            # Multipart form data
            files = []
            data = {
                "content": content,
                "type": message_type,
            }

            for attachment in attachments:
                files.append(("attachments", attachment))

            response = await self.client.request(
                "POST",
                f"{base}/{conversation_id}/messages",
                data=data,
                files=files,
                headers=self._visitor_headers(conversation_id),
            )
        else:
            # JSON request
            response = await self.client.request(
                "POST",
                f"{base}/{conversation_id}/messages",
                json={"content": content, "type": message_type},
                headers=self._visitor_headers(conversation_id),
            )

        return Message.model_validate(response.json())

    async def get_messages(
        self,
        conversation_id: str,
        params: PaginationParams | None = None,
    ) -> MessagePage:
        """Get messages for a conversation (visitor token sent automatically when held)"""
        query_params = params.model_dump(exclude_none=True) if params else {}

        response = await self.client.request(
            "GET",
            f"{self._base_for(conversation_id)}/{conversation_id}/messages",
            params=query_params,
            headers=self._visitor_headers(conversation_id),
        )
        return MessagePage.model_validate(response.json())

    async def mark_as_read(self, conversation_id: str, message_id: str) -> None:
        """Mark message as read. Operator-only: needs a signed-in teammate's access token; an
        API key gets 403 (there is no key endpoint for it)."""
        await self.client.request(
            "POST",
            f"/api/conversations/{conversation_id}/messages/{message_id}/read",
        )

    async def send_typing(self, conversation_id: str) -> None:
        """Send typing indicator"""
        await self.client.send("user.typing", {"conversationId": conversation_id})
