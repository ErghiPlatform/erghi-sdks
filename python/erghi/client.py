"""Erghi SDK Client"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from typing import Any, Callable
from urllib.parse import urljoin

import httpx
import websockets
from typing_extensions import Self
from websockets.asyncio.client import ClientConnection

from .errors import (
    ApiError,
    AuthenticationError,
    ErghiError,
    ErrorEnvelope,
    HubException,
    NetworkError,
    NotFoundError,
    RateLimitError,
    ValidationError,
    parse_error_envelope,
)
from .resources.auth import AuthResource
from .resources.chat import ChatResource
from .resources.contacts import ContactsResource
from .resources.inbox import InboxResource
from .resources.insights import InsightsResource
from .resources.platform import KnowledgeResource, WebhooksResource
from .resources.reply_engines import AgentRuntimeResource, ReplyEnginesResource
from .resources.social import SocialResource
from .resources.workforce import WorkforceResource
from .resources.workspace import WorkspaceResource

logger = logging.getLogger(__name__)

# ASP.NET Core SignalR's JSON Hub Protocol terminates every frame with this character.
_RECORD_SEPARATOR = "\x1e"

# Real hub broadcast names (Erghi.Conversation/Api/Hubs/ChatHub.cs /
# ConversationRealtimeNotifier.cs) mapped onto this SDK's documented dotted event names, so
# existing `client.on("message.received", ...)`-style consumer code keeps working unchanged.
_HUB_EVENT_MAP = {
    "MessageReceived": "message.received",
    "MessageRead": "message.read",
    "UserTyping": "user.typing",
    "ConversationClosed": "conversation.closed",
    "ConversationAssigned": "conversation.assigned",
}


PRODUCTION_API_URL = "https://api.erghi.ai"


def _envelope_of(error: httpx.HTTPStatusError) -> ErrorEnvelope:
    """The parsed error body of a failed response (never raises; an empty body gets the status default)."""
    try:
        data: Any = error.response.json()
    except ValueError:
        data = None
    return parse_error_envelope(error.response.status_code, data, error.response.headers)


def _ws_scheme(url: str) -> str:
    """http(s) hub URLs connect over ws(s)."""
    for http, ws in (("https://", "wss://"), ("http://", "ws://")):
        if url.startswith(http):
            return ws + url[len(http) :]
    return url


class ErghiClient:
    """Main Erghi SDK Client"""

    def __init__(
        self,
        api_url: str = PRODUCTION_API_URL,
        ws_url: str | None = None,
        api_key: str | None = None,
        access_token: str | None = None,
        client_id: str | None = None,
        client_secret: str | None = None,
        workspace_id: str | None = None,
        account_id: str | None = None,
        timeout: float = 30.0,
        debug: bool = False,
    ) -> None:
        """
        Initialize Erghi client

        Args:
            api_url: API base URL (default https://api.erghi.ai)
            ws_url: Real-time hub base URL (default: derived from api_url)
            api_key: API key for authentication
            access_token: Access token (JWT)
            client_id: Client ID for M2M authentication
            client_secret: Client Secret for M2M authentication
            workspace_id: Workspace ID
            account_id: Account ID
            timeout: Request timeout in seconds
            debug: Enable debug logging
        """
        api_url = api_url.rstrip("/")
        self.api_url = api_url
        self.ws_url = (ws_url or api_url).rstrip("/")
        self.api_key = api_key
        self.access_token = access_token
        self.client_id = client_id
        self.client_secret = client_secret
        self.workspace_id = workspace_id
        self.account_id = account_id
        self.visitor_id: str | None = None
        # conversation id -> visitor token (the credential a visitor holds for its own conversation)
        self._visitor_tokens: dict[str, str] = {}
        self.timeout = timeout
        self.debug = debug

        if debug:
            logging.basicConfig(level=logging.DEBUG)

        # Initialize HTTP client
        self._http_client = httpx.AsyncClient(
            base_url=api_url,
            timeout=timeout,
            headers={"Content-Type": "application/json"},
        )

        # Real-time hub connection (SignalR protocol over a raw websocket -- see connect())
        self._ws: ClientConnection | None = None
        self._ws_task: asyncio.Task | None = None
        self._ping_task: asyncio.Task | None = None
        self._event_handlers: dict[str, list[Callable]] = {}
        self._reconnect_attempts = 0
        self._max_reconnect_attempts = 5
        self._pending_invocations: dict[str, asyncio.Future[Any]] = {}

        # Initialize resources
        self.auth = AuthResource(self)
        self.chat = ChatResource(self)
        self.workspace = WorkspaceResource(self)
        self.insights = InsightsResource(self)
        self.knowledge = KnowledgeResource(self)
        self.webhooks = WebhooksResource(self)
        self.inbox = InboxResource(self)
        self.workforce = WorkforceResource(self)
        self.social = SocialResource(self)
        self.contacts = ContactsResource(self)
        self.reply_engines = ReplyEnginesResource(self)
        self.agent_runtime = AgentRuntimeResource(self)

    async def __aenter__(self) -> Self:
        """Async context manager entry"""
        return self

    async def __aexit__(self, *args: object) -> None:
        """Async context manager exit"""
        await self.close()

    async def close(self) -> None:
        """Close client connections"""
        await self.disconnect()
        await self._http_client.aclose()

    async def authenticate(self) -> str:
        """Authenticate using Client Credentials to obtain a JWT token"""
        if not self.client_id or not self.client_secret:
            raise AuthenticationError("client_id and client_secret are required for token exchange")

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                url = urljoin(self.api_url + "/", "api/v1/auth/token")
                response = await client.post(
                    url,
                    json={
                        "grant_type": "client_credentials",
                        "client_id": self.client_id,
                        "client_secret": self.client_secret,
                    },
                    headers={"Content-Type": "application/json"},
                )
                response.raise_for_status()
                data = response.json()
                token = str(data["access_token"])
                self.set_access_token(token)
                return token
        except httpx.HTTPStatusError as e:
            # The token endpoint keeps RFC 6749: ``error`` is the OAuth code, ``error_description`` its text.
            envelope = _envelope_of(e)
            err = AuthenticationError(f"Failed to authenticate: {envelope.message}")
            err.apply_envelope(envelope)
            raise err
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as e:
            raise AuthenticationError(f"Failed to authenticate: {e!s}")

    async def authenticate_visitor(self, widget_id: str, jwt_token: str) -> str:
        """Authenticate a visitor using a signed JWT from the customer's backend."""
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                url = urljoin(self.api_url + "/", "api/conversations/identity")
                response = await client.post(
                    url,
                    json={
                        "widgetId": widget_id,
                        "jwtToken": jwt_token,
                    },
                    headers={"Content-Type": "application/json"},
                )
                response.raise_for_status()
                data = response.json()
                self.visitor_id = str(data.get("visitorId", data.get("VisitorId")))
                return self.visitor_id
        except httpx.HTTPStatusError as e:
            envelope = _envelope_of(e)
            err = AuthenticationError(f"Failed to authenticate visitor: {envelope.message}")
            err.apply_envelope(envelope)
            raise err
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as e:
            raise AuthenticationError(f"Failed to authenticate visitor: {e!s}")

    def _get_headers(self) -> dict[str, str]:
        """Get request headers"""
        headers: dict[str, str] = {}

        if self.api_key:
            headers["X-API-Key"] = self.api_key

        if self.access_token:
            headers["Authorization"] = f"Bearer {self.access_token}"

        if self.workspace_id:
            headers["X-Workspace-Id"] = self.workspace_id

        if self.account_id:
            headers["X-Account-Id"] = self.account_id

        return headers

    async def request(
        self,
        method: str,
        path: str,
        **kwargs: Any,
    ) -> httpx.Response:
        """Make HTTP request"""
        if self.client_id and self.client_secret and not self.access_token:
            try:
                await self.authenticate()
            except AuthenticationError as e:
                logger.error(f"Auto-authentication failed: {e}")

        try:
            headers = self._get_headers()
            headers.update(kwargs.pop("headers", {}))

            response = await self._http_client.request(
                method,
                path,
                headers=headers,
                **kwargs,
            )

            response.raise_for_status()
            return response

        except httpx.HTTPStatusError as e:
            raise self._handle_error(e)
        except httpx.RequestError as e:
            raise NetworkError(f"Network request failed: {e!s}", details=str(e))

    def _handle_error(self, error: httpx.HTTPStatusError) -> ErghiError:
        """Turn an HTTP error response into the matching ``ErghiError``.

        Reads the platform's error envelope (``{error, message, code, errors?, ...}``) and the older shapes
        (see :func:`erghi.errors.parse_error_envelope`), so the same code works against the current server and
        the one before it. An empty or non-JSON body gets the status default code.
        """
        response = error.response
        try:
            data: Any = response.json()
        except ValueError:
            data = None
        envelope = parse_error_envelope(response.status_code, data, response.headers)
        message = envelope.message
        if message == f"HTTP {response.status_code}":
            message = str(error)

        status_code = response.status_code
        result: ErghiError
        if status_code == 400:
            result = ValidationError(message, envelope.errors)
        elif status_code == 401:
            result = AuthenticationError(message)
        elif status_code == 404:
            result = NotFoundError(message)
        elif status_code == 429:
            result = RateLimitError(
                message, envelope.retry_after if envelope.retry_after is not None else 60
            )
        else:
            reason = (
                data.get("reason")
                if isinstance(data, dict) and isinstance(data.get("reason"), str)
                else None
            )
            # Keep the whole body so the server's machine code (``details["code"]``, for example
            # ``offer_taken`` or ``private_reply_used``) is not lost; ``error_code`` carries it too.
            result = ApiError(
                message,
                status_code,
                data if data is not None else envelope.errors,
                envelope.code,
                reason,
            )
        result.apply_envelope(envelope)
        return result

    def set_access_token(self, token: str) -> None:
        """Set access token"""
        self.access_token = token

    def set_visitor_token(self, conversation_id: str, visitor_token: str) -> None:
        """Remember a conversation's visitor token (``chat.create_conversation`` does this itself).

        Call it to resume a conversation created earlier, with the ``visitor_token`` you stored.
        """
        self._visitor_tokens[conversation_id] = visitor_token

    def get_visitor_token(self, conversation_id: str) -> str | None:
        """The visitor token held for a conversation, if any."""
        return self._visitor_tokens.get(conversation_id)

    def clear_visitor_token(self, conversation_id: str) -> None:
        """Forget a conversation's visitor token."""
        self._visitor_tokens.pop(conversation_id, None)

    def uses_client_credentials(self) -> bool:
        """True when this client signs in with an API key's ``client_id`` + ``client_secret``."""
        return bool(self.client_id and self.client_secret)

    def set_workspace_id(self, workspace_id: str) -> None:
        """Set workspace ID"""
        self.workspace_id = workspace_id

    async def connect(self) -> None:
        """Connect to the real-time hub.

        Speaks the SignalR negotiate/handshake protocol a real ASP.NET Core SignalR hub
        requires (a POST to /negotiate for a connection token, then a JSON handshake record
        before any invocation frames are accepted), implemented directly on top of the
        `websockets` library since no official/maintained SignalR client exists for Python.
        """
        if self._ws_is_open():
            return

        try:
            connection_token = await self._negotiate()
            ws_url = (
                f"{_ws_scheme(self.ws_url)}/hubs/chat?id={connection_token}"
                f"&access_token={self.access_token or ''}"
            )
            self._ws = await websockets.connect(ws_url)
            await self._handshake()

            self._reconnect_attempts = 0
            logger.debug("Hub connected")

            self._ws_task = asyncio.create_task(self._listen())
            self._ping_task = asyncio.create_task(self._keepalive())

            await self._emit("connected", {})

        except Exception as e:  # noqa: BLE001 - any failure falls back to reconnecting
            logger.error(f"Hub connection failed: {e}")
            await self._reconnect()

    async def _negotiate(self) -> str:
        """POST /hubs/chat/negotiate to obtain the connection token the WebSocket URL needs.
        Requests negotiateVersion=1 explicitly and prefers connectionToken (that version's
        field) over connectionId (the older/v0 field) if both are present."""
        scheme = "https" if self.ws_url.startswith(("wss://", "https://")) else "http"
        base = scheme + "://" + self.ws_url.split("://", 1)[-1]
        url = urljoin(base + "/", "hubs/chat/negotiate")

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(
                url, params={"negotiateVersion": 1}, headers=self._get_headers()
            )
            response.raise_for_status()
            data = response.json()

        if data.get("url"):
            # Azure SignalR-style redirect to a different endpoint -- not used by this
            # platform's self-hosted deployment, but fail clearly instead of silently
            # connecting to the wrong place if it ever is.
            raise ErghiError(
                "Hub negotiate returned a redirect target; not supported", "WS_NEGOTIATE_REDIRECT"
            )

        token = data.get("connectionToken") or data.get("connectionId")
        if not token:
            raise ErghiError(
                "Hub negotiate response had no connection token", "WS_NEGOTIATE_FAILED"
            )
        return str(token)

    def _ws_is_open(self) -> bool:
        """`websockets` 14+ replaced the connection object's `.closed` property with a
        `.state` enum (`websockets.State.OPEN`/`CLOSED`/...) -- `.closed` no longer exists on
        the connection object `websockets.connect()` returns."""
        return self._ws is not None and self._ws.state is websockets.State.OPEN

    async def _handshake(self) -> None:
        """Send the SignalR handshake request record and wait for the response record --
        required before the server will accept any invocation frames."""
        assert self._ws is not None
        await self._ws.send(json.dumps({"protocol": "json", "version": 1}) + _RECORD_SEPARATOR)

        raw = await self._ws.recv()
        text = raw.decode() if isinstance(raw, bytes) else raw
        record, _, _rest = text.partition(_RECORD_SEPARATOR)
        response = json.loads(record) if record else {}

        if response.get("error"):
            raise ErghiError(f"Hub handshake failed: {response['error']}", "WS_HANDSHAKE_FAILED")

    async def disconnect(self) -> None:
        """Disconnect from the hub."""
        for task_attr in ("_ping_task", "_ws_task"):
            task = getattr(self, task_attr)
            if task:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
                setattr(self, task_attr, None)

        for future in self._pending_invocations.values():
            if not future.done():
                future.cancel()
        self._pending_invocations.clear()

        if self._ws:
            await self._ws.close()
            self._ws = None

    async def invoke(self, method: str, *args: Any, wait_for_result: bool = True) -> Any:
        """Invoke a real hub method (e.g. "SendTyping", "JoinConversation", "MarkAsRead").

        By default waits for the server's Completion message and raises HubException if the
        server rejected the call -- notably including ConversationOwnershipHubFilter denying
        access to a conversation outside the caller's own workspace, which the previous
        transport could never have surfaced since it never spoke to a real hub at all.
        """
        if not self._ws_is_open():
            raise ErghiError("Hub is not connected", "WS_NOT_CONNECTED")

        message: dict[str, Any] = {"type": 1, "target": method, "arguments": list(args)}

        future: asyncio.Future[Any] | None = None
        invocation_id: str | None = None
        if wait_for_result:
            invocation_id = str(uuid.uuid4())
            message["invocationId"] = invocation_id
            future = asyncio.get_event_loop().create_future()
            self._pending_invocations[invocation_id] = future

        assert self._ws is not None  # guaranteed by the _ws_is_open() check above
        await self._ws.send(json.dumps(message) + _RECORD_SEPARATOR)

        if future is not None:
            try:
                return await asyncio.wait_for(future, timeout=self.timeout)
            finally:
                if invocation_id is not None:
                    self._pending_invocations.pop(invocation_id, None)
        return None

    async def send(self, event_type: str, data: Any) -> None:
        """Maps a {type, data} event onto the matching hub method invocation.
        Fire-and-forget -- does not wait for a server response."""
        if event_type == "user.typing":
            conversation_id = (data or {}).get("conversationId")
            await self.invoke("SendTyping", conversation_id, wait_for_result=False)
        else:
            raise ErghiError(
                f"Unsupported real-time event type: {event_type}", "UNSUPPORTED_EVENT_TYPE"
            )

    async def join_conversation(self, conversation_id: str) -> None:
        """Join a conversation's real-time group -- required before UserTyping/MessageRead
        events for that conversation are delivered to this connection. Raises HubException if
        the conversation isn't in the caller's own workspace."""
        await self.invoke("JoinConversation", conversation_id)

    async def leave_conversation(self, conversation_id: str) -> None:
        await self.invoke("LeaveConversation", conversation_id, wait_for_result=False)

    async def mark_as_read(self, conversation_id: str, message_id: str) -> None:
        await self.invoke("MarkAsRead", conversation_id, message_id)

    def on(self, event: str, handler: Callable) -> None:
        """Register event handler"""
        if event not in self._event_handlers:
            self._event_handlers[event] = []
        self._event_handlers[event].append(handler)

    def off(self, event: str, handler: Callable | None = None) -> None:
        """Unregister event handler"""
        if event not in self._event_handlers:
            return

        if handler is None:
            del self._event_handlers[event]
        else:
            self._event_handlers[event].remove(handler)

    async def _emit(self, event: str, data: Any) -> None:
        """Emit event to handlers"""
        if event in self._event_handlers:
            for handler in self._event_handlers[event]:
                try:
                    result = handler(data)
                    if asyncio.iscoroutine(result):
                        await result
                except Exception as e:  # noqa: BLE001 - one bad handler must not stop the rest
                    logger.error(f"Error in event handler: {e}")

    async def _keepalive(self) -> None:
        """SignalR's JSON protocol expects periodic client activity, not just server pings --
        matches the default @microsoft/signalr client's 15-second keep-alive interval."""
        try:
            while True:
                await asyncio.sleep(15)
                if self._ws_is_open():
                    assert self._ws is not None
                    await self._ws.send(json.dumps({"type": 6}) + _RECORD_SEPARATOR)
        except asyncio.CancelledError:
            pass

    async def _listen(self) -> None:
        """Listen for hub messages. A single WebSocket text frame can contain multiple
        record-separator-terminated JSON records, so each frame is split before parsing."""
        try:
            async for raw in self._ws:  # type: ignore
                text = raw.decode() if isinstance(raw, bytes) else raw
                for record in text.split(_RECORD_SEPARATOR):
                    if record:
                        await self._handle_record(record)

        except websockets.exceptions.ConnectionClosed:
            logger.debug("Hub connection closed")
            await self._emit("disconnected", {})
            await self._reconnect()

    async def _handle_record(self, record: str) -> None:
        try:
            message = json.loads(record)
        except json.JSONDecodeError:
            logger.error(f"Failed to parse hub message: {record}")
            return

        msg_type = message.get("type")

        if msg_type == 1:
            # Invocation from the server -- a hub broadcast (MessageReceived, UserTyping, ...).
            target = message.get("target")
            arguments = message.get("arguments") or []
            event_name = _HUB_EVENT_MAP.get(target, target)
            logger.debug(f"Hub event: {target}")
            await self._emit(event_name, arguments[0] if arguments else None)

        elif msg_type == 3:
            # Completion -- the response to one of our own invoke() calls.
            invocation_id = message.get("invocationId")
            future = self._pending_invocations.get(invocation_id) if invocation_id else None
            if future and not future.done():
                if message.get("error"):
                    future.set_exception(HubException(message["error"]))
                else:
                    future.set_result(message.get("result"))

        elif msg_type == 6:
            # Server ping -- no application-level response required beyond our own keepalive.
            pass

        elif msg_type == 7:
            # Server-initiated close.
            logger.debug(f"Hub sent close: {message.get('error')}")
            await self._emit("disconnected", {})
            if message.get("allowReconnect"):
                await self._reconnect()

        # Types 2 (StreamItem), 4 (StreamInvocation), 5 (CancelInvocation) are not used by
        # ChatHub/VisitorChatHub -- no client-to-server or server-to-client streaming today.

    async def _reconnect(self) -> None:
        """Reconnect to the hub."""
        if self._reconnect_attempts >= self._max_reconnect_attempts:
            logger.error("Max reconnect attempts reached")
            return

        self._reconnect_attempts += 1
        delay = min(2**self._reconnect_attempts, 30)

        logger.debug(f"Reconnecting in {delay}s (attempt {self._reconnect_attempts})")
        await asyncio.sleep(delay)

        await self.connect()
