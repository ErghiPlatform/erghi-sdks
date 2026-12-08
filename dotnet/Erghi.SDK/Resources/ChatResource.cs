using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Erghi.SDK.Errors;
using Erghi.SDK.Models;

namespace Erghi.SDK.Resources;

/// <summary>
/// Provides chat operations: conversations, messages, typing indicators.
/// </summary>
public sealed class ChatResource
{
    private readonly HttpClient _http;
    private readonly ErghiClient _client;

    private static readonly JsonSerializerOptions _json =
        new() { PropertyNameCaseInsensitive = true };

    internal ChatResource(HttpClient http, ErghiClient client)
    {
        _http = http;
        _client = client;
    }

    private const string MemberConversations = "/api/conversations";
    private const string KeyConversations = "/api/v1/agent/conversations";

    /// <summary>A workspace API key (client id + secret) uses the key-scoped endpoints, which need the
    /// <c>chat:read</c> / <c>chat:write</c> scopes; a signed-in teammate's token uses the member ones.</summary>
    private string Base => _client.UsesClientCredentials ? KeyConversations : MemberConversations;

    /// <summary>Endpoints for one conversation. A client that holds the conversation's visitor token (it created
    /// the conversation) acts as that visitor, so it uses the visitor endpoints even when it also has an API key.</summary>
    private string BaseFor(string conversationId) =>
        _client.GetVisitorToken(conversationId) is not null ? MemberConversations : Base;

    /// <summary>Send a request, adding <c>X-Visitor-Token</c> when the client holds one for the conversation.
    /// Operators (access token or API key) send none and authenticate with their credential.</summary>
    private Task<HttpResponseMessage> SendAsync(
        HttpMethod method, string url, string conversationId, HttpContent? content, CancellationToken ct)
    {
        var request = new HttpRequestMessage(method, url) { Content = content };
        if (_client.GetVisitorToken(conversationId) is { } token)
            request.Headers.TryAddWithoutValidation("X-Visitor-Token", token);
        return _http.SendAsync(request, ct);
    }

    // ── Conversations ────────────────────────────────────────────────────────

    /// <summary>Get a single conversation by ID. Sends the visitor token when the client holds one.</summary>
    public async Task<Conversation> GetConversationAsync(string conversationId, CancellationToken ct = default)
    {
        var response = await SendAsync(HttpMethod.Get, $"{BaseFor(conversationId)}/{conversationId}", conversationId, null, ct);
        return await ReadAsync<Conversation>(response, ct);
    }

    /// <summary>List conversations with optional pagination. Operator call: an API key needs <c>chat:read</c>.</summary>
    public async Task<PaginatedResponse<Conversation>> ListConversationsAsync(
        int page = 1, int limit = 20, string? status = null, CancellationToken ct = default)
    {
        var query = $"?page={page}&limit={limit}";
        if (status is not null) query += $"&status={status}";

        var response = await _http.GetAsync($"{Base}{query}", ct);
        return await ReadAsync<PaginatedResponse<Conversation>>(response, ct);
    }

    /// <summary>Create a new conversation for a widget. The response carries the conversation's visitor token;
    /// the client keeps it and sends it as <c>X-Visitor-Token</c> on this conversation's later calls
    /// (<see cref="GetConversationAsync"/>, <see cref="SendMessageAsync"/>, <see cref="GetMessagesAsync"/>).</summary>
    public async Task<Conversation> CreateConversationAsync(
        CreateConversationRequest request, CancellationToken ct = default)
    {
        if (request.VisitorId is null && _client.VisitorId is not null)
        {
            request = request with { VisitorId = _client.VisitorId };
        }
        var response = await _http.PostAsJsonAsync("/api/conversations", request, ct);
        var conversation = await ReadAsync<Conversation>(response, ct);
        if (!string.IsNullOrEmpty(conversation.VisitorToken))
            _client.SetVisitorToken(conversation.Id, conversation.VisitorToken);
        return conversation;
    }

    /// <summary>Close an open conversation. Operator-only: an access token or API key (<c>chat:write</c>).</summary>
    public async Task<Conversation> CloseConversationAsync(string conversationId, CancellationToken ct = default)
    {
        var response = await _http.PostAsync($"{Base}/{conversationId}/close", null, ct);
        return await ReadAsync<Conversation>(response, ct);
    }

    /// <summary>Assign a conversation to an agent. Works with a teammate's token or an API key
    /// (<c>chat:write</c>, through <c>/api/v1/agent</c>).</summary>
    public async Task<Conversation> AssignConversationAsync(
        string conversationId, string agentId, CancellationToken ct = default)
    {
        if (_client.UsesClientCredentials)
        {
            var assigned = await _http.PostAsJsonAsync(
                $"{KeyConversations}/{conversationId}/assign", new { agentId }, ct);
            await EnsureSuccessAsync(assigned, ct);
            return await GetConversationAsync(conversationId, ct);
        }
        var response = await _http.PostAsJsonAsync(
            $"/api/conversations/{conversationId}/assign", new { agentId }, ct);
        return await ReadAsync<Conversation>(response, ct);
    }

    // ── Messages ─────────────────────────────────────────────────────────────

    /// <summary>Get paginated messages for a conversation.</summary>
    public async Task<PaginatedResponse<Message>> GetMessagesAsync(
        string conversationId, int page = 1, int limit = 50, CancellationToken ct = default)
    {
        var response = await SendAsync(
            HttpMethod.Get, $"{BaseFor(conversationId)}/{conversationId}/messages?page={page}&limit={limit}",
            conversationId, null, ct);
        return await ReadAsync<PaginatedResponse<Message>>(response, ct);
    }

    /// <summary>Send a text message to a conversation. As a visitor (the client created the conversation) the
    /// visitor token is sent automatically; with an API key (<c>chat:write</c>) it is sent as an agent reply.</summary>
    public async Task<Message> SendMessageAsync(
        string conversationId, SendMessageRequest request, CancellationToken ct = default)
    {
        var response = await SendAsync(
            HttpMethod.Post, $"{BaseFor(conversationId)}/{conversationId}/messages", conversationId,
            JsonContent.Create(request), ct);
        return await ReadAsync<Message>(response, ct);
    }

    /// <summary>Send a message with file attachments (multipart form).</summary>
    public async Task<Message> SendMessageWithAttachmentAsync(
        string conversationId, string content, Stream file, string fileName,
        string contentType = "application/octet-stream", CancellationToken ct = default)
    {
        if (BaseFor(conversationId) != MemberConversations)
            throw new ErghiException(
                "Attachments cannot be sent with an API key; use a signed-in teammate's token.",
                "ATTACHMENTS_NOT_SUPPORTED_FOR_API_KEYS");

        using var form = new MultipartFormDataContent();
        form.Add(new StringContent(content), "content");
        form.Add(new StreamContent(file) { Headers = { ContentType = new(contentType) } },
            "attachments", fileName);

        var response = await SendAsync(
            HttpMethod.Post, $"/api/conversations/{conversationId}/messages", conversationId, form, ct);
        return await ReadAsync<Message>(response, ct);
    }

    /// <summary>Mark all messages in a conversation as read. Operator-only: needs a signed-in teammate's access
    /// token; an API key gets 403 (there is no key endpoint for it).</summary>
    public async Task MarkAsReadAsync(string conversationId, CancellationToken ct = default)
    {
        var response = await _http.PostAsync(
            $"/api/conversations/{conversationId}/read", null, ct);
        await EnsureSuccessAsync(response, ct);
    }

    /// <summary>Send a typing indicator via SignalR hub.</summary>
    public async Task SendTypingAsync(string conversationId, bool isTyping, CancellationToken ct = default)
    {
        await _client.SendTypingAsync(conversationId, isTyping, ct);
    }

    // ── Widgets ──────────────────────────────────────────────────────────────

    /// <summary>Get a widget by its ID.</summary>
    public async Task<Widget> GetWidgetAsync(string widgetId, CancellationToken ct = default)
    {
        var response = await _http.GetAsync($"/api/widgets/{widgetId}", ct);
        return await ReadAsync<Widget>(response, ct);
    }

    /// <summary>List all widgets for the current workspace.</summary>
    public async Task<List<Widget>> ListWidgetsAsync(CancellationToken ct = default)
    {
        var response = await _http.GetAsync("/api/widgets", ct);
        return await ReadAsync<List<Widget>>(response, ct);
    }

    /// <summary>Create a new chat widget.</summary>
    public async Task<Widget> CreateWidgetAsync(CreateWidgetRequest request, CancellationToken ct = default)
    {
        var response = await _http.PostAsJsonAsync("/api/widgets", request, ct);
        return await ReadAsync<Widget>(response, ct);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response, CancellationToken ct)
    {
        var body = await response.Content.ReadAsStringAsync(ct);

        if (response.IsSuccessStatusCode)
        {
            return JsonSerializer.Deserialize<T>(body, _json)
                ?? throw new ErghiException("Empty response body", "EMPTY_RESPONSE");
        }

        ThrowForStatus(response.StatusCode, body);
        throw new ErghiException($"HTTP {(int)response.StatusCode}", "HTTP_ERROR");
    }

    private static async Task EnsureSuccessAsync(HttpResponseMessage response, CancellationToken ct)
    {
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            ThrowForStatus(response.StatusCode, body);
        }
    }

    private static void ThrowForStatus(System.Net.HttpStatusCode status, string body)
    {
        var code = (int)status;
        var msg = TryGetMessage(body) ?? $"HTTP {code}";
        throw code switch
        {
            401 => new AuthenticationException(msg),
            400 => new ValidationException(msg, body),
            404 => new NotFoundException(msg),
            429 => new RateLimitException(msg),
            _ => new ErghiException(msg, "HTTP_ERROR", code),
        };
    }

    private static string? TryGetMessage(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            foreach (var key in new[] { "message", "error" })
            {
                if (doc.RootElement.TryGetProperty(key, out var prop) && prop.ValueKind == JsonValueKind.String)
                    return prop.GetString();
            }
        }
        catch { }
        return null;
    }
}
