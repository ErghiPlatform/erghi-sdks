using System.Net.Http.Json;
using System.Reflection;
using Microsoft.AspNetCore.SignalR.Client;
using Erghi.SDK.Errors;
using Erghi.SDK.Models;
using Erghi.SDK.Resources;
using Erghi.SDK.Auth;

namespace Erghi.SDK;

/// <summary>
/// Main entry point for the Erghi SDK.
/// Provides authenticated HTTP resources and a real-time SignalR connection.
/// </summary>
public sealed class ErghiClient : IAsyncDisposable
{
    private readonly ErghiConfig _config;
    private readonly HttpClient _http;
    private HubConnection? _hub;

    // Read from assembly metadata (set by the csproj's <Version>) rather than a
    // literal, so this can never drift from the actual published package version.
    private static readonly string SdkVersion =
        typeof(ErghiClient).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion
        ?? typeof(ErghiClient).Assembly.GetName().Version?.ToString()
        ?? "unknown";

    // ── Resource accessors ───────────────────────────────────────────────────

    public AuthResource Auth { get; }
    public ChatResource Chat { get; }
    public WorkspaceResource Workspace { get; }
    public InsightsResource Insights { get; }
    public InboxResource Inbox { get; }
    public WorkforceResource Workforce { get; }
    public SocialResource Social { get; }
    public ContactsResource Contacts { get; }
    /// <summary>Reply engines: create and bind the agents that answer your widgets (needs <c>configure_ai</c>).</summary>
    public ReplyEnginesResource ReplyEngines { get; }
    /// <summary>Answer turns from your own agent (needs an API key with <c>agent:runtime</c>).</summary>
    public AgentRuntimeResource AgentRuntime { get; }

    public string? VisitorId => _config.VisitorId;

    private readonly System.Collections.Concurrent.ConcurrentDictionary<string, string> _visitorTokens = new();

    /// <summary>Remember a conversation's visitor token (<c>Chat.CreateConversationAsync</c> does this itself).
    /// Call it to resume a conversation created earlier, with the <c>VisitorToken</c> you stored.</summary>
    public void SetVisitorToken(string conversationId, string visitorToken) =>
        _visitorTokens[conversationId] = visitorToken;

    /// <summary>The visitor token held for a conversation, if any.</summary>
    public string? GetVisitorToken(string conversationId) =>
        _visitorTokens.TryGetValue(conversationId, out var token) ? token : null;

    /// <summary>Forget a conversation's visitor token.</summary>
    public void ClearVisitorToken(string conversationId) => _visitorTokens.TryRemove(conversationId, out _);

    /// <summary>True when the client was configured with an API key's client id and secret. Conversation
    /// calls then use the key-scoped <c>/api/v1/agent/conversations</c> endpoints.</summary>
    internal bool UsesClientCredentials =>
        !string.IsNullOrEmpty(_config.ClientId) && !string.IsNullOrEmpty(_config.ClientSecret);

    // ── Connection state ─────────────────────────────────────────────────────

    public bool IsConnected => _hub?.State == HubConnectionState.Connected;

    // ── Events ────────────────────────────────────────────────────────────────

    /// <summary>Fires when a new chat message is received via SignalR.</summary>
    public event Action<Message>? MessageReceived;

    /// <summary>Fires when a user typing indicator is received.</summary>
    public event Action<TypingEvent>? UserTyping;

    /// <summary>Fires when a user comes online.</summary>
    public event Action<string>? UserOnline;

    /// <summary>Fires when a user goes offline.</summary>
    public event Action<string>? UserOffline;

    /// <summary>Fires when the SignalR connection is established.</summary>
    public event Action? Connected;

    /// <summary>Fires when the SignalR connection is dropped.</summary>
    public event Action<Exception?>? Disconnected;

    // ── Constructor ───────────────────────────────────────────────────────────

    public ErghiClient(ErghiConfig config)
    {
        _config = config ?? throw new ArgumentNullException(nameof(config));

        Auth = new AuthResource(null!, this); // Dummy HTTP client for now, initialized properly below
        Chat = new ChatResource(null!, this);
        Workspace = new WorkspaceResource(null!);
        Insights = new InsightsResource(null!);
        Inbox = new InboxResource(null!);
        Workforce = new WorkforceResource(null!);
        Social = new SocialResource(null!);
        Contacts = new ContactsResource(null!);
        ReplyEngines = new ReplyEnginesResource(null!);
        AgentRuntime = new AgentRuntimeResource(null!);

        var handler = new M2MAuthHandler(config, token =>
        {
            Auth.StoreM2MTokens(token);
        });

        _http = new HttpClient(handler)
        {
            BaseAddress = new Uri(config.ApiUrl.TrimEnd('/') + "/"),
            Timeout = config.Timeout,
        };

        _http.DefaultRequestHeaders.Add("Accept", "application/json");
        _http.DefaultRequestHeaders.Add("X-SDK-Version", SdkVersion);
        _http.DefaultRequestHeaders.Add("X-SDK-Language", "dotnet");

        if (config.ApiKey is not null)
            _http.DefaultRequestHeaders.Add("X-API-Key", config.ApiKey);

        if (config.WorkspaceId is not null)
            _http.DefaultRequestHeaders.Add("X-Workspace-Id", config.WorkspaceId);

        if (config.AccountId is not null)
            _http.DefaultRequestHeaders.Add("X-Account-Id", config.AccountId);

        if (config.AccessToken is not null)
            SetAccessToken(config.AccessToken);

        // Re-initialize resource structures with the actual HttpClient that uses the M2M handler
        Auth = new AuthResource(_http, this);
        Chat = new ChatResource(_http, this);
        Workspace = new WorkspaceResource(_http);
        Insights = new InsightsResource(_http);
        Inbox = new InboxResource(_http, this);
        Workforce = new WorkforceResource(_http);
        Social = new SocialResource(_http);
        Contacts = new ContactsResource(_http, this);
        ReplyEngines = new ReplyEnginesResource(_http);
        AgentRuntime = new AgentRuntimeResource(_http);
    }

    /// <summary>
    /// Authenticate a visitor using a signed JWT from the customer's backend.
    /// </summary>
    public async Task<string> AuthenticateVisitorAsync(string widgetId, string jwtToken, CancellationToken ct = default)
    {
        var url = new Uri(_http.BaseAddress!, "api/conversations/identity");
        var payload = new { widgetId, jwtToken };

        var response = await _http.PostAsJsonAsync(url, payload, ct);

        if (!response.IsSuccessStatusCode)
        {
            var err = ErrorFactory.From((int)response.StatusCode, await response.Content.ReadAsStringAsync(ct), response.Headers);
            throw new AuthenticationException($"Failed to authenticate visitor: {err.Message}")
            { ServerCode = err.ServerCode, Errors = err.Errors, Extras = err.Extras };
        }

        var data = await response.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>(cancellationToken: ct);
        if (data.TryGetProperty("visitorId", out var vId) || data.TryGetProperty("VisitorId", out vId))
        {
            _config.VisitorId = vId.GetString();
            return _config.VisitorId!;
        }

        throw new AuthenticationException("Visitor ID not found in identity response.");
    }

    // ── SignalR ───────────────────────────────────────────────────────────────

    /// <summary>
    /// Connect to the Erghi SignalR hub and begin receiving real-time events.
    /// Must be authenticated before calling this method.
    /// </summary>
    public async Task ConnectAsync(CancellationToken ct = default)
    {
        if (IsConnected) return;

        if (Auth.AccessToken is null)
            throw new AuthenticationException("Must be authenticated before connecting to the hub.");

        _hub = new HubConnectionBuilder()
            .WithUrl(_config.ResolvedHubUrl, opts =>
            {
                opts.AccessTokenProvider = () => Task.FromResult<string?>(Auth.AccessToken);

                if (_config.WorkspaceId is not null)
                    opts.Headers["X-Workspace-Id"] = _config.WorkspaceId;

                if (_config.AccountId is not null)
                    opts.Headers["X-Account-Id"] = _config.AccountId;
            })
            .WithAutomaticReconnect()
            .Build();

        RegisterHubHandlers();

        _hub.Closed += ex =>
        {
            if (_config.Debug)
                Console.Error.WriteLine($"[Erghi] Hub disconnected: {ex?.Message}");
            Disconnected?.Invoke(ex);
            return Task.CompletedTask;
        };

        _hub.Reconnected += _ =>
        {
            if (_config.Debug)
                Console.WriteLine("[Erghi] Hub reconnected.");
            Connected?.Invoke();
            return Task.CompletedTask;
        };

        try
        {
            await _hub.StartAsync(ct);
            if (_config.Debug)
                Console.WriteLine($"[Erghi] Connected to hub: {_config.ResolvedHubUrl}");
            Connected?.Invoke();
        }
        catch (Exception ex)
        {
            throw new NetworkException("Failed to connect to Erghi hub.", ex);
        }
    }

    /// <summary>Disconnect from the SignalR hub.</summary>
    public async Task DisconnectAsync(CancellationToken ct = default)
    {
        if (_hub is not null)
        {
            await _hub.StopAsync(ct);
            if (_config.Debug)
                Console.WriteLine("[Erghi] Disconnected from hub.");
        }
    }

    /// <summary>Join a conversation room to receive its messages.</summary>
    public async Task JoinConversationAsync(string conversationId, CancellationToken ct = default)
    {
        EnsureConnected();
        await _hub!.InvokeAsync("JoinConversation", conversationId, ct);
    }

    /// <summary>Leave a conversation room.</summary>
    public async Task LeaveConversationAsync(string conversationId, CancellationToken ct = default)
    {
        EnsureConnected();
        await _hub!.InvokeAsync("LeaveConversation", conversationId, ct);
    }

    /// <summary>Broadcast a typing indicator to other participants.</summary>
    public async Task SendTypingAsync(string conversationId, bool isTyping, CancellationToken ct = default)
    {
        if (!IsConnected) return;
        await _hub!.InvokeAsync("SendTyping", conversationId, isTyping, ct);
    }

    // ── Token management ──────────────────────────────────────────────────────

    internal void SetAccessToken(string token)
    {
        _http.DefaultRequestHeaders.Remove("Authorization");
        _http.DefaultRequestHeaders.Add("Authorization", $"Bearer {token}");
    }

    internal void ClearAccessToken()
    {
        _http.DefaultRequestHeaders.Remove("Authorization");
    }

    // ── IAsyncDisposable ──────────────────────────────────────────────────────

    public async ValueTask DisposeAsync()
    {
        if (_hub is not null)
        {
            await _hub.DisposeAsync();
        }
        _http.Dispose();
    }

    // ── Private helpers ────────────────────────────────────────────────────────

    private void RegisterHubHandlers()
    {
        _hub!.On<Message>("ReceiveMessage", msg =>
        {
            if (_config.Debug)
                Console.WriteLine($"[Erghi] Message from {msg.Sender}: {msg.Content}");
            MessageReceived?.Invoke(msg);
        });

        _hub.On<TypingEvent>("UserTyping", evt =>
        {
            if (_config.Debug)
                Console.WriteLine($"[Erghi] Typing: {evt.UserId} isTyping={evt.IsTyping}");
            UserTyping?.Invoke(evt);
        });

        _hub.On<string>("UserOnline", userId =>
        {
            if (_config.Debug)
                Console.WriteLine($"[Erghi] Online: {userId}");
            UserOnline?.Invoke(userId);
        });

        _hub.On<string>("UserOffline", userId =>
        {
            if (_config.Debug)
                Console.WriteLine($"[Erghi] Offline: {userId}");
            UserOffline?.Invoke(userId);
        });
    }

    private void EnsureConnected()
    {
        if (!IsConnected)
            throw new NetworkException("Not connected to Erghi hub. Call ConnectAsync first.");
    }
}
