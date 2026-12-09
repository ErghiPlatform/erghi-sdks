# Erghi .NET SDK

Official .NET SDK for the [Erghi Platform](https://erghi.ai) — real-time chat via SignalR integration.

[![NuGet](https://img.shields.io/nuget/v/Erghi.SDK.svg)](https://www.nuget.org/packages/Erghi.SDK)
[![.NET](https://img.shields.io/badge/.NET-10.0-purple.svg)](https://dotnet.microsoft.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](../../LICENSE)

## Features

- ✅ Full async/await API with `CancellationToken` support
- 🔐 JWT authentication with automatic token management
- 💬 Real-time messaging via SignalR hub
- 🔄 Automatic reconnection with exponential backoff
- 📦 Strongly-typed models with nullable reference types
- 🛠️ Dependency injection friendly
- 🧪 Fully tested against the live Erghi stack

## Requirements

- .NET 10.0+
- `Microsoft.AspNetCore.SignalR.Client` 10.0.0

## Installation

```bash
dotnet add package Erghi.SDK
```

Or via the NuGet Package Manager:

```
Install-Package Erghi.SDK
```

## Quick Start

`ApiUrl` defaults to `https://api.erghi.ai`; set it only for a local or self-hosted stack
(for example `http://localhost:5080`). The real-time hub URL is derived from it (`{ApiUrl}/hubs/chat`).

### As your workspace, with an API key

For server-side code, scripts and integrations. Create a key in the Erghi dashboard under
**Deploy → Agent API keys** with only the scopes it needs, and pass its client ID and secret. The
client exchanges them for an access token at `POST /api/v1/auth/token`, caches it and renews it
before it expires. API keys are on the Growth and Enterprise plans.

```csharp
using Erghi.SDK;
using Erghi.SDK.Models;

await using var client = new ErghiClient(new ErghiConfig
{
    ApiUrl = "https://api.erghi.ai",
    ClientId = Environment.GetEnvironmentVariable("ERGHI_CLIENT_ID"),
    ClientSecret = Environment.GetEnvironmentVariable("ERGHI_CLIENT_SECRET"),
});

var summary = await client.Insights.SummaryAsync();

// Real-time events from the SignalR hub
client.MessageReceived += msg =>
    Console.WriteLine($"[{msg.Sender}]: {msg.Content}");

await client.ConnectAsync();
await client.JoinConversationAsync("conversation-id");
```

### As a teammate

For your own internal tools. Pass an access token you already have, or sign in with the teammate's
Erghi email and password. The token carries that person's role and permissions.

```csharp
await using var client = new ErghiClient(new ErghiConfig
{
    ApiUrl = "https://api.erghi.ai",
    AccessToken = "<a teammate access token>",
});

// or, without a token:
// await client.Auth.LoginAsync(new LoginRequest("teammate@example.com", "..."));
```

Never put a client secret or a teammate's password in an app that you ship to customers.

The `ApiKey` option is not used for authentication: it is sent as an `X-API-Key` header that the
platform ignores. Use `ClientId` and `ClientSecret`, or `AccessToken`.

## Configuration

```csharp
var config = new ErghiConfig
{
    // Base URL of the Erghi API gateway (default: https://api.erghi.ai; use http://localhost:5080 for the local Docker stack)
    ApiUrl = "https://api.erghi.ai",

    // Optional: override SignalR hub URL (derived from ApiUrl when not set)
    // Default: {ApiUrl}/hubs/chat
    HubUrl = "https://api.erghi.ai/hubs/chat",

    // An API key's client ID and secret, exchanged for a token automatically
    ClientId = Environment.GetEnvironmentVariable("ERGHI_CLIENT_ID"),
    ClientSecret = Environment.GetEnvironmentVariable("ERGHI_CLIENT_SECRET"),

    // Or: a teammate's access token (JWT)
    // AccessToken = "<a teammate access token>",

    // Workspace ID — sent as X-Workspace-Id header on every request
    WorkspaceId = "your-workspace-id",

    // HTTP request timeout (default: 30 seconds)
    Timeout = TimeSpan.FromSeconds(30),

    // Enable console debug logging (default: false)
    Debug = true,
};
```

## Authentication

### Register

```csharp
var auth = await client.Auth.RegisterAsync(new RegisterRequest(
    Email: "user@example.com",
    Password: "SecurePassword123!",
    FirstName: "John",
    LastName: "Doe"
));

Console.WriteLine($"User ID: {auth.User.Id}");
Console.WriteLine($"Token: {auth.AccessToken}");
```

### Login

```csharp
var auth = await client.Auth.LoginAsync(
    new LoginRequest("user@example.com", "SecurePassword123!")
);
```

### Refresh Token

```csharp
var refreshed = await client.Auth.RefreshAsync(auth.RefreshToken);
```

### Get Current User

```csharp
var user = await client.Auth.MeAsync();
Console.WriteLine($"Hello, {user.FirstName}!");
```

### Logout

```csharp
await client.Auth.LogoutAsync();
```

## Chat Operations

### Create a Conversation

```csharp
var conversation = await client.Chat.CreateConversationAsync(
    new CreateConversationRequest(
        WidgetId: "your-widget-id",
        Metadata: new Dictionary<string, string>
        {
            ["source"] = "dotnet-app",
            ["page"] = "/checkout",
        }
    )
);
```

### Chatting as the end user (visitor)

`CreateConversationAsync` returns a per-conversation `VisitorToken` and the client keeps it. Every
later call for that conversation (messages, attachments) sends it as `X-Visitor-Token`
automatically. To resume after a restart, persist `conversation.Id` and `conversation.VisitorToken`
yourself and call `client.SetVisitorToken(conversationId, token)`.

`CloseConversationAsync` and mark-as-read are operator calls: use a teammate's access token (an API
key works for everything except mark-as-read). With an API key, `Chat` and `Contacts` (list, get,
update) and the conversation labels and notes calls use the key-capable `/api/v1/agent/*` routes.
Contact block, unblock, erase, notes and merge, and set-labels, need a teammate's token, and the
`blocked` filter on `Contacts.ListAsync` is not available with a key.

### Send a Message

```csharp
var message = await client.Chat.SendMessageAsync(
    conversation.Id,
    new SendMessageRequest("Hello! I need help with my order.")
);
```

### Get Message History

```csharp
var history = await client.Chat.GetMessagesAsync(conversation.Id);

Console.WriteLine($"{history.Total} total messages");
foreach (var msg in history.Data)
{
    Console.WriteLine($"[{msg.CreatedAt:HH:mm}] {msg.Sender}: {msg.Content}");
}
```

### Close a Conversation

```csharp
var closed = await client.Chat.CloseConversationAsync(conversation.Id);
Console.WriteLine($"Status: {closed.Status}"); // Closed
```

## Real-Time Events (SignalR)

### Connect and Subscribe

```csharp
// Subscribe to events before connecting
client.MessageReceived += msg =>
    Console.WriteLine($"📨 New message from {msg.Sender}: {msg.Content}");

client.UserTyping += evt =>
    Console.WriteLine($"✍️  User {evt.UserId} is typing: {evt.IsTyping}");

client.UserOnline += userId =>
    Console.WriteLine($"🟢 {userId} came online");

client.UserOffline += userId =>
    Console.WriteLine($"🔴 {userId} went offline");

client.Connected += () =>
    Console.WriteLine("Hub connected");

client.Disconnected += ex =>
    Console.WriteLine($"Hub disconnected: {ex?.Message}");

// Connect (must be authenticated first)
await client.ConnectAsync();
```

### Join / Leave Conversation Rooms

```csharp
// Join a room to receive its messages
await client.JoinConversationAsync(conversation.Id);

// Leave when done
await client.LeaveConversationAsync(conversation.Id);
```

### Typing Indicators

```csharp
// Broadcast "user is typing" to other participants
await client.SendTypingAsync(conversation.Id, isTyping: true);

// Broadcast "user stopped typing"
await client.SendTypingAsync(conversation.Id, isTyping: false);
```

### Disconnect

```csharp
await client.DisconnectAsync();
```

## Identity Verification & Webhooks

`ErghiHmac` is a static utility for server-side use only. Never call it from a browser or mobile
client, since it requires your workspace's secret.

```csharp
using Erghi.SDK;

// On your backend, after the user logs in. The secret is the widget identity secret from the
// dashboard, used as the WHOLE string exactly as shown, including its `whsec_` prefix.
var identityToken = ErghiHmac.CreateIdentityToken(
    currentUser.Id, Environment.GetEnvironmentVariable("ERGHI_WIDGET_SECRET")!,
    lifetime: TimeSpan.FromHours(1),   // the server rejects more than 24 hours
    claims: new Dictionary<string, object> { ["email"] = currentUser.Email });
// Hand `identityToken` to the widget (data-identity-token) or to conversation creation.
```

`GenerateIdentityHash` is obsolete: superseded by signed identity tokens (`CreateIdentityToken`); the hash still works for GUID visitor ids.

Verifying an incoming webhook (Erghi signs with the Standard Webhooks headers `webhook-id`,
`webhook-timestamp` and `webhook-signature`; use the raw body):

```csharp
using Erghi.SDK;

[HttpPost("webhooks/erghi")]
public async Task<IActionResult> HandleWebhook()
{
    using var reader = new StreamReader(Request.Body);
    var payload = await reader.ReadToEndAsync();

    if (!ErghiHmac.VerifyWebhookSignature(payload, name => Request.Headers[name].ToString(), _webhookSecret))
    {
        return Unauthorized();
    }

    // ... process the event
    return Ok();
}
```

`ErghiWebhooks.Verify` does the same check but throws a typed reason.

## Reply Engine (your own agent answers your widget)

A reply engine sends a widget's visitor messages to **your** agent instead of Erghi AI. Four modes: `Webhook` (Erghi POSTs
each turn to your URL), `LiveConnection` (your agent connects out to Erghi over SignalR, no public URL), `Queue` (SQS) and
`CustomModel` (Erghi calls an OpenAI-compatible endpoint you name). The full protocol is in `docs/REPLY_ENGINE.md` of the platform.

**Admin** (`configure_ai`; use a signed-in teammate token or an API key that holds it):

```csharp
var created = await client.ReplyEngines.CreateAsync(new CreateReplyEngineRequest
{
    Mode = ReplyEngineModes.Webhook, Name = "Support agent", Url = "https://agent.example.com/erghi", TimeoutSeconds = 20,
});
var signingSecret = created.Secret;   // whsec_..., returned ONCE: store it now
await client.ReplyEngines.SetWidgetBindingAsync(widgetId, new WidgetReplyEngineBinding(Default: created.Id));
var test = await client.ReplyEngines.TestAsync(created.Id);   // test.Ok / test.ErrorCode
```

**Verify a webhook** (Standard Webhooks: `webhook-id`, `webhook-timestamp`, `webhook-signature`; rejects deliveries older than 5 minutes).
Always verify the raw body before parsing it:

```csharp
TurnRequest turn = ErghiWebhooks.VerifyAndParseTurn(signingSecret, h => Request.Headers[h].ToString(), rawBody);
// throws WebhookVerificationException (Reason: missing_headers, bad_timestamp, timestamp_too_old,
// timestamp_in_future, no_matching_signature). ErghiWebhooks.TryVerify returns a bool instead.
```

**Answer a turn** (API key client id and secret holding `agent:runtime`; the workspace is the key's):

```csharp
await using var client = new ErghiClient(new ErghiConfig { ApiUrl = "https://api.erghi.ai", ClientId = id, ClientSecret = secret });
await client.AgentRuntime.TypingAsync(turn.TurnId);
await client.AgentRuntime.ReplyAsync(turn.TurnId, AgentReply.Of($"{turn.TurnId}:1", "Your order shipped today."));
// also: HandoffAsync, DeclineAsync, GetTurnAsync, TakeBackAsync(conversationId), PostBotMessageAsync
```

The idempotency key is required: a retry with the same key posts nothing twice. A turn that already ended throws
`ErghiApiException` with `Code` `turn_closed` (see `Reason`) or `turn_superseded`; stop working on it.

**Live connection** with automatic reconnect: after every reconnect the client calls the hub's `Resume(lastSequence)` so
open turns sent while you were offline arrive again, and a turn is never raised twice:

```csharp
await using var agent = new AgentRuntimeClient(new AgentRuntimeOptions
    { ApiUrl = "https://api.erghi.ai", EngineId = engineId, ClientId = id, ClientSecret = secret });
agent.TurnRequested += async turn =>
{
    if ((await agent.AckAsync(turn.TurnId)).Claimed != true) return;   // another instance claimed it
    await agent.ReplyCompleteAsync(turn.TurnId, AgentReply.Of($"{turn.TurnId}:1", "Hello!"));
};
await agent.StartAsync();
```

A runnable version of both modes is in `examples/ReplyEngine`. Store `agent.LastSequence` if you want a restarted process to catch up
(`AgentRuntimeOptions.LastSequence`).

## Workspace Management

```csharp
// List workspaces
var workspaces = await client.Workspace.ListAsync();

// Create a workspace
var workspace = await client.Workspace.CreateAsync(
    new CreateWorkspaceRequest(Name: "Acme Corp")
);

Console.WriteLine($"Workspace ID: {workspace.Id}");
```

## Inbox and Contacts

Workspace operations: use a signed-in teammate's access token on your server (workspace API keys cannot hold these permissions), never in a visitor's browser. The workspace comes from the credential. Contacts, notifications and `unassign` need platform PR #256; see the Inbox and contacts guide (`docs/docs/guides/INBOX_AND_CONTACTS.md` in erghi-sdks).

```csharp
var labels = await client.Inbox.ListLabelsAsync();
var vip = await client.Inbox.CreateLabelAsync("VIP", "#d97706");
await client.Inbox.AddConversationLabelAsync(conversationId, vip.Id);
await client.Inbox.CreateCannedResponseAsync("hi", "Hello! How can I help?");

var page = await client.Contacts.ListAsync(search: "ann", pageSize: 20); // requires #256
await client.Contacts.BlockAsync(page.Items[0].Id);
```

## Workforce and Social Inbox

Workspace operations; the workspace comes from the credential, never from a parameter. Management calls accept a `manage_workforce` / `moderate_social` API key. Own status and offers need `view_conversations`, which a key can never hold, so use a signed-in teammate's access token for those. The server's error code is in `ErghiException.ServerCode`.

```csharp
// Workforce: partial settings update, 0 turns a timer off
await client.Workforce.UpdateSettingsAsync(new UpdateWorkforceSettingsRequest
{
    IdleAwayMinutes = 0,
    RequireAwayReason = true,
});
var reason = await client.Workforce.CreateAwayReasonAsync("Lunch", maxMinutes: 30);
await client.Workforce.SetAgentStatusAsync(agentId, "away", reasonId: reason.Id);
var report = await client.Workforce.GetAgentStatusReportAsync(from: DateTimeOffset.UtcNow.AddDays(-7));

// Social inbox (403 social_inbox_unavailable when the workspace does not have it)
var comments = await client.Social.ListCommentsAsync(needsAttention: true);
await client.Social.ReplyToCommentAsync(comments.Items[0].Id, "Thanks, we have sent you a DM.");
try
{
    await client.Social.PrivateReplyToCommentAsync(comments.Items[0].Id, "Hi, how can we help?");
}
catch (ErghiException ex) when (ex.ServerCode == "private_reply_used")
{
    // Meta allows one private reply per comment
}
```

Connecting a Facebook Page or Instagram account is a browser-only Meta login and is not part of the SDK; connect in the admin portal.

## Error Handling

```csharp
using Erghi.SDK.Errors;

try
{
    await client.Auth.LoginAsync(new LoginRequest("bad@email.com", "wrong"));
}
catch (AuthenticationException ex)
{
    Console.Error.WriteLine($"Login failed: {ex.Message}");
}
catch (ValidationException ex)
{
    Console.Error.WriteLine($"Validation error: {ex.Message}");
}
catch (NetworkException ex)
{
    Console.Error.WriteLine($"Network error: {ex.Message}");
    // ex.InnerException contains the original HttpRequestException
}
catch (ErghiException ex)
{
    // Base exception for all Erghi SDK errors
    Console.Error.WriteLine($"SDK error [{ex.StatusCode}]: {ex.Message}");
}
```

| Exception | When thrown |
|-----------|-------------|
| `AuthenticationException` | 401 — invalid credentials or expired token |
| `ValidationException` | 422 — request failed validation |
| `NetworkException` | Connection failure or SignalR error |
| `ErghiException` | Base class — any other API error |

## Dependency Injection

Use the SDK in ASP.NET Core apps with DI:

```csharp
// Program.cs
builder.Services.AddSingleton(new ErghiConfig
{
    ApiUrl = builder.Configuration["Erghi:ApiUrl"]!,
    ClientId = builder.Configuration["Erghi:ClientId"],
    ClientSecret = builder.Configuration["Erghi:ClientSecret"],
    WorkspaceId = builder.Configuration["Erghi:WorkspaceId"],
});

builder.Services.AddScoped<ErghiClient>();
```

```csharp
// appsettings.json
{
  "Erghi": {
    "ApiUrl": "https://api.erghi.ai",
    "ClientId": "your-client-id",
    // Keep ClientSecret out of appsettings.json: use user secrets or an environment
    // variable (Erghi__ClientSecret).
    "WorkspaceId": "your-workspace-id"
  }
}
```

```csharp
// MyService.cs
public class ChatService(ErghiClient client)
{
    public async Task<Message> SendSupportMessageAsync(string conversationId, string text)
    {
        return await client.Chat.SendMessageAsync(
            conversationId,
            new SendMessageRequest(text)
        );
    }
}
```

## Connection State

```csharp
// Check if the SignalR hub is connected
if (client.IsConnected)
{
    await client.SendTypingAsync(conversationId, true);
}
```

## Running the Example

```bash
# Clone the SDK repo
git clone https://github.com/ErghiPlatform/erghi-sdks.git
cd erghi-sdks/dotnet/examples

# Start the Erghi platform first (from the main repo)
# docker compose up

dotnet run
```

The example exercises the full flow: register → login → create workspace → create conversation → connect SignalR → send messages → fetch history → close conversation → disconnect.

## License

MIT — © 2026 Erghi Platform
