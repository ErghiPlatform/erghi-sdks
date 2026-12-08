# Erghi Python SDK

Official Python SDK for the [Erghi Platform](https://erghi.ai).

## Installation

```bash
pip install erghi-sdk
```

## Quick Start

`api_url` defaults to `https://api.erghi.ai`, and the real-time hub URL (`ws_url`) is derived from
it. Set `api_url` only to point at a local or self-hosted stack.

### As your workspace, with an API key

For server-side code, scripts and integrations. Create a key in the Erghi dashboard under
**Deploy → Agent API keys** with only the scopes it needs, and pass its client ID and secret. The
client exchanges them for an access token at `POST /api/v1/auth/token` on the first request and
reuses it. API keys are on the Growth and Enterprise plans.

```python
import asyncio
import os

from erghi import ErghiClient

async def main():
    async with ErghiClient(
        api_url="https://api.erghi.ai",
        ws_url="wss://api.erghi.ai",
        client_id=os.environ["ERGHI_CLIENT_ID"],
        client_secret=os.environ["ERGHI_CLIENT_SECRET"],
    ) as client:
        summary = await client.insights.summary()
        labels = await client.inbox.list_labels()

        # Real-time events (after the first request, so the client has its token)
        client.on("message.received", lambda data: print(f"New message: {data}"))
        await client.connect()
        await asyncio.sleep(3600)

if __name__ == "__main__":
    asyncio.run(main())
```

### As a teammate

For your own internal tools. Pass an access token you already have, or sign in with the teammate's
Erghi email and password. The token carries that person's role and permissions.

```python
from erghi import ErghiClient, LoginRequest

async with ErghiClient(
    api_url="https://api.erghi.ai",
    access_token="<a teammate access token>",
) as client:
    user = await client.auth.me()

# or, without a token:
async with ErghiClient(api_url="https://api.erghi.ai") as client:
    await client.auth.login(LoginRequest(email="teammate@example.com", password="..."))
```

Never put a client secret or a teammate's password in an app that you ship to customers.

The `api_key` option is not used for authentication: it is sent as an `X-API-Key` header that the
platform ignores. Use a client ID and secret, or an access token.

## Authentication

### Register

```python
from erghi import RegisterRequest

auth_response = await client.auth.register(
    RegisterRequest(
        email="user@example.com",
        password="SecurePassword123!",
        first_name="John",
        last_name="Doe",
    )
)
```

### Login

```python
from erghi import LoginRequest

auth_response = await client.auth.login(
    LoginRequest(
        email="user@example.com",
        password="SecurePassword123!",
    )
)
```

### Refresh Token

```python
auth_response = await client.auth.refresh("refresh-token")
```

### Logout

```python
await client.auth.logout()
```

## Chat Operations

### Create Conversation

```python
conversation = await client.chat.create_conversation(
    widget_id="widget-id",
    metadata={"custom_data": "value"},
)
```

### Chatting as the end user (visitor)

`create_conversation` returns a per-conversation `visitor_token` and the client keeps it. Every
later call for that conversation (messages, attachments, voice) sends it as `X-Visitor-Token`
automatically. To resume after a restart, persist `conversation.id` and `conversation.visitor_token`
yourself and call `client.set_visitor_token(conversation_id, token)`.

```python
client = ErghiClient(api_url="https://api.erghi.ai")  # no credentials
conv = await client.chat.create_conversation(widget_id="widget-id")
await client.chat.send_message(conv.id, content="When is my next payout?")
page = await client.chat.get_messages(conv.id)
```

`close_conversation` and `mark_as_read` are operator calls: use a teammate's access token (an API key
works for everything except `mark_as_read`). With an API key, `chat`, `contacts` (list, get, update)
and the conversation labels and notes calls use the key-capable `/api/v1/agent/*` routes. Contact
block, unblock, erase, notes and merge, and `set_conversation_labels`, need a teammate's token, and
`contacts.list(blocked=...)` is not available with a key.

### Send Message

```python
message = await client.chat.send_message(
    conversation_id="conversation-id",
    content="Hello!",
)
```

### Send Message with Attachments

```python
with open("document.pdf", "rb") as f:
    message = await client.chat.send_message(
        conversation_id="conversation-id",
        content="Here is the file",
        attachments=[f],
    )
```

### Get Messages

```python
from erghi.types import PaginationParams

response = await client.chat.get_messages(
    conversation_id="conversation-id",
    params=PaginationParams(
        page=1,
        limit=50,
        sort="createdAt",
        order="desc",
    ),
)

print(f"Total messages: {response.total}")
for message in response.data:
    print(f"{message.sender}: {message.content}")
```

## WebSocket Real-time Events

```python
# Connect to WebSocket
await client.connect()

# Listen for new messages
def on_message(message):
    print(f"New message: {message}")

client.on("message.received", on_message)

# Listen for typing indicators
client.on("user.typing", lambda data: print(f"User typing: {data}"))

# Listen for conversation assignment
client.on("conversation.assigned", lambda data: print(f"Assigned: {data}"))

# Send typing indicator
await client.chat.send_typing("conversation-id")

# Disconnect
await client.disconnect()
```

## Workspace Management

```python
# List workspaces
workspaces = await client.workspace.list()

# Create workspace
workspace = await client.workspace.create(
    name="My Company",
    company_website="https://example.com",  # optional
)

# Switch workspace
client.workspace.switch_workspace("workspace-id")
```

## Identity Verification & Webhooks (Server-Side)

`create_identity_token` and `verify_webhook_signature` are stateless module-level functions; they
don't need an `ErghiClient` instance. Only call them from your backend. Never ship your widget
identity secret or webhook secret to the browser.

```python
from erghi import create_identity_token, verify_webhook_signature

# On your server, after the user logs in. The secret is the widget identity secret from the
# dashboard, used as the WHOLE string exactly as shown, including its `whsec_` prefix.
identity_token = create_identity_token(
    str(current_user.id),
    settings.ERGHI_WIDGET_SECRET,
    expires_in_seconds=3600,               # the server rejects more than 24 hours
    claims={"email": current_user.email},  # becomes {{identity.email}}
)
# Hand `identity_token` to the widget (`data-identity-token`) or to
# `client.chat.create_conversation(widget_id, identity_token=identity_token)`.

# In your webhook handler. Use the raw body, not the parsed JSON. Erghi signs deliveries with
# the Standard Webhooks headers webhook-id, webhook-timestamp and webhook-signature.
def handle_webhook(request):
    if not verify_webhook_signature(request.body, request.headers, settings.ERGHI_WEBHOOK_SECRET):
        return HttpResponseUnauthorized("Invalid signature")

    event = json.loads(request.body)
    # ... handle event
```

`verify_webhook(secret, headers, body)` does the same check but raises a typed reason (bad
signature, stale timestamp). `generate_identity_hash` is deprecated: superseded by signed
identity tokens (`create_identity_token`); the hash still works for GUID visitor ids.

## Widgets, knowledge base and webhooks

```python
await client.chat.create_widget("Support", "support", allowed_domains=["https://shop.example.com"])
await client.knowledge.add_document("Returns", "Returns are accepted within 30 days...")
hits = await client.knowledge.search("refund policy")
hook = await client.webhooks.create("https://example.com/hooks/erghi", ["conversation.created"])
# hook["secret"] (whsec_...) is returned once. Store it for verify_webhook_signature.
```

## Reply Engine (your own agent answers visitors)

Bind an agent of your own to a widget so it answers visitors instead of Erghi AI. The workspace always comes from your credential, never from a parameter.

```python
from erghi import ErghiClient, ReplyEngineWrite

async with ErghiClient(api_url="https://api.erghi.ai", access_token=teammate_token) as client:
    engine = await client.reply_engines.create(
        ReplyEngineWrite(name="Support agent", mode="Webhook", url="https://agent.example.com/erghi")
    )
    print(engine.secret)  # whsec_..., shown once: store it
    await client.reply_engines.set_widget_binding("<widget-id>", default=engine.id)
```

Receive turns on your webhook, verify the raw body, and answer with an API key that holds `agent:runtime`:

```python
from erghi import AgentReply, ErghiClient, WebhookVerificationError, parse_turn_webhook

# inside your web handler (raw_body is bytes, headers the request headers)
try:
    turn = parse_turn_webhook(WEBHOOK_SECRET, headers, raw_body)
except WebhookVerificationError:
    return 401

agent = ErghiClient(api_url="https://api.erghi.ai", client_id=KEY_ID, client_secret=KEY_SECRET)
await agent.agent_runtime.typing(turn.turn_id)
await agent.agent_runtime.reply(
    turn.turn_id, AgentReply.of(f"{turn.turn_id}-1", "Hello from my agent")
)
```

A turn that ended answers 409: `ApiError` with `error_code` `turn_closed` or `turn_superseded`. Stop work on it.

## Inbox and Contacts

Workspace operations: use a signed-in teammate's access token on your server (workspace API keys cannot hold these permissions), never in a visitor's browser. The workspace comes from the credential. Contacts, notifications and `unassign` need platform PR #256; see the Inbox and contacts guide (`docs/docs/guides/INBOX_AND_CONTACTS.md` in erghi-sdks).

```python
labels = await client.inbox.list_labels()
vip = await client.inbox.create_label("VIP", color="#d97706")
await client.inbox.add_conversation_label(conversation_id, vip.id)
await client.inbox.create_canned_response("hi", "Hello! How can I help?")

page = await client.contacts.list(search="ann", page_size=20)  # requires #256
await client.contacts.block(page.items[0].id)
```

## Workforce and Social Inbox

Workspace operations; the workspace comes from the credential, never from a parameter. Management calls accept a `manage_workforce` / `moderate_social` API key. Own status and offers need `view_conversations`, which a key can never hold, so use a signed-in teammate's access token for those. Server error codes are in `error.details["code"]`.

```python
# Workforce: partial settings update, 0 turns a timer off
await client.workforce.update_settings(idle_away_minutes=0, require_away_reason=True)
reason = await client.workforce.create_away_reason("Lunch", max_minutes=30)
await client.workforce.set_agent_status(agent_id, "away", reason_id=reason.id)
report = await client.workforce.get_agent_status_report(from_="2026-11-01", to="2026-11-08")

# Social inbox (403 social_inbox_unavailable when the workspace does not have it)
page = await client.social.list_comments(needs_attention=True)
await client.social.reply_to_comment(page.items[0].id, "Thanks, we have sent you a DM.")
try:
    await client.social.private_reply_to_comment(page.items[0].id, "Hi, how can we help?")
except ErghiError as err:
    if err.details and err.details.get("code") == "private_reply_used":
        ...
```

Connecting a Facebook Page or Instagram account is a browser-only Meta login and is not part of the SDK; connect in the admin portal.

## Error Handling

```python
from erghi import (
    AuthenticationError,
    ValidationError,
    RateLimitError,
    NetworkError,
    NotFoundError,
)

try:
    await client.auth.login(
        LoginRequest(email="invalid", password="wrong")
    )
except AuthenticationError as e:
    print(f"Login failed: {e.message}")
except ValidationError as e:
    print(f"Validation errors: {e.details}")
except RateLimitError as e:
    print(f"Rate limited. Retry after {e.retry_after}s")
except NetworkError as e:
    print(f"Network error: {e.message}")
except NotFoundError:
    print("Resource not found")
```

## Type Safety

The SDK is fully typed with Pydantic models:

```python
from erghi.types import User, Message, Conversation, AuthResponse

user: User = await client.auth.me()
messages: PaginatedResponse = await client.chat.get_messages("conv-id")

# Type checking with mypy
reveal_type(user)  # Revealed type is "User"
```

## Configuration

```python
client = ErghiClient(
    # API base URL (default: http://localhost:5000, a local development server)
    api_url="https://api.erghi.ai",

    # Real-time hub base URL; the client connects to {ws_url}/hubs/chat
    # (default: ws://localhost:5002, a local development server)
    ws_url="wss://api.erghi.ai",

    # An API key's client ID and secret, exchanged for a token automatically
    client_id=os.environ["ERGHI_CLIENT_ID"],
    client_secret=os.environ["ERGHI_CLIENT_SECRET"],

    # Or: a teammate's access token (JWT)
    # access_token="<a teammate access token>",
    
    # Request timeout in seconds (default: 30.0)
    timeout=30.0,
    
    # Enable debug logging (default: False)
    debug=True,
)
```

## Context Manager

Use the client as an async context manager for automatic cleanup:

```python
async with ErghiClient(api_url="https://api.erghi.ai") as client:
    user = await client.auth.me()
    # Connections automatically closed on exit
```

## Advanced Usage

### Custom Event Handlers

```python
class MyEventHandler:
    async def handle_message(self, data):
        print(f"Message: {data}")
        # Process message asynchronously
        await self.process_message(data)
    
    async def process_message(self, data):
        # Custom processing logic
        pass

handler = MyEventHandler()
client.on("message.received", handler.handle_message)
```

### Concurrent Operations

```python
import asyncio

# Run multiple operations concurrently
results = await asyncio.gather(
    client.chat.get_conversation("conv-1"),
    client.chat.get_conversation("conv-2"),
    client.chat.get_messages("conv-1"),
)

conversation1, conversation2, messages = results
```

## Development

### Install development dependencies

```bash
pip install -e ".[dev]"
```

### Run tests

```bash
pytest
```

### Run tests with coverage

```bash
pytest --cov=erghi --cov-report=html
```

### Format code

```bash
black erghi tests
```

### Lint code

```bash
ruff check erghi tests
```

### Type checking

```bash
mypy erghi
```

## License

MIT
