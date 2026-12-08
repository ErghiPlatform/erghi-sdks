"""Widgets, knowledge base and outgoing webhook endpoints."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from ..client import ErghiClient


class KnowledgeResource:
    """Knowledge base documents the assistant answers from."""

    def __init__(self, client: ErghiClient) -> None:
        self.client = client

    async def add_document(
        self,
        title: str,
        content: str,
        *,
        source: str | None = None,
        kind: str | None = None,
    ) -> dict[str, Any]:
        """Ingest a text document (POST /api/v1/rag/documents/ingest)."""
        body: dict[str, Any] = {"title": title, "content": content}
        if source is not None:
            body["source"] = source
        if kind is not None:
            body["kind"] = kind
        response = await self.client.request("POST", "/api/v1/rag/documents/ingest", json=body)
        return dict(response.json())

    async def search(self, query: str) -> Any:
        """Search the knowledge base (GET /api/v1/rag/search?query=)."""
        response = await self.client.request("GET", "/api/v1/rag/search", params={"query": query})
        return response.json()

    async def list_documents(self) -> Any:
        """List documents (GET /api/v1/rag/documents)."""
        response = await self.client.request("GET", "/api/v1/rag/documents")
        return dict(response.json())


class WebhooksResource:
    """Outgoing webhook endpoints. Verify deliveries with ``verify_webhook_signature``."""

    def __init__(self, client: ErghiClient) -> None:
        self.client = client

    async def create(
        self, url: str, event_types: list[str], description: str | None = None
    ) -> dict[str, Any]:
        """Create an endpoint. The response carries the ``whsec_`` secret once; store it."""
        body: dict[str, Any] = {"url": url, "eventTypes": event_types}
        if description is not None:
            body["description"] = description
        response = await self.client.request("POST", "/api/v1/webhooks", json=body)
        return dict(response.json())

    async def list(self) -> Any:
        response = await self.client.request("GET", "/api/v1/webhooks")
        return response.json()

    async def event_types(self) -> Any:
        """The event type names an endpoint can subscribe to."""
        response = await self.client.request("GET", "/api/v1/webhooks/event-types")
        return response.json()
