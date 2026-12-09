using System.Net;
using System.Text;
using Erghi.SDK.Models;
using Erghi.SDK.Resources;
using Xunit;

namespace Erghi.SDK.Tests;

/// <summary>The visitor token returned at conversation creation is kept and sent as X-Visitor-Token.</summary>
public class VisitorTokenTests
{
    private const string Conv = """
        {"id":"c-1","workspaceId":"w-1","widgetId":"wd-1","visitorId":"v-1","assignedAgentId":null,
         "status":"Open","channel":"web_widget","startedAt":"2026-12-08T10:00:00Z","closedAt":null,
         "metadata":null,"visitorToken":"vt-secret"}
        """;
    private const string Msg = """
        {"id":"m-1","conversationId":"c-1","sender":"visitor","senderId":null,"type":"Text","content":"hi",
         "attachments":null,"createdAt":"2026-12-08T10:00:00Z","readAt":null,"isAI":false,"aiModel":null}
        """;
    private const string Page = """{"data":[],"total":0,"page":1,"limit":50,"totalPages":0}""";

    private sealed class Stub : HttpMessageHandler
    {
        public List<HttpRequestMessage> Seen { get; } = [];
        public List<string> Bodies { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Seen.Add(request);
            Bodies.Add(request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct));
            var path = request.RequestUri!.AbsolutePath;
            var body = path.EndsWith("/messages")
                ? (request.Method == HttpMethod.Get ? Page : Msg)
                : Conv;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(body, Encoding.UTF8, "application/json"),
            };
        }
    }

    private static (Stub, ChatResource, ErghiClient) Make(ErghiConfig config)
    {
        var stub = new Stub();
        var http = new HttpClient(stub) { BaseAddress = new Uri("http://erghi.test/") };
        var client = new ErghiClient(config);
        return (stub, new ChatResource(http, client), client);
    }

    private static ErghiConfig Visitor => new() { ApiUrl = "http://erghi.test" };

    private static string? Token(HttpRequestMessage r) =>
        r.Headers.TryGetValues("X-Visitor-Token", out var v) ? v.Single() : null;

    [Fact]
    public async Task VisitorChat_SendsTheTokenOnEveryConversationCall()
    {
        var (stub, chat, _) = Make(Visitor);

        var conversation = await chat.CreateConversationAsync(new CreateConversationRequest("wd-1"));
        Assert.Equal("vt-secret", conversation.VisitorToken);
        Assert.Null(Token(stub.Seen[0])); // nothing to send before it exists

        await chat.SendMessageAsync("c-1", new SendMessageRequest("hello"));
        await chat.GetMessagesAsync("c-1");
        await chat.GetConversationAsync("c-1");

        foreach (var request in stub.Seen.Skip(1))
        {
            Assert.Equal("vt-secret", Token(request));
            Assert.StartsWith("/api/conversations/c-1", request.RequestUri!.AbsolutePath);
            Assert.Null(request.Headers.Authorization);
        }
        Assert.Contains("\"content\":\"hello\"", stub.Bodies[1]);
    }

    [Fact]
    public async Task ATokenCanBeRestoredToResumeAConversation()
    {
        var (stub, chat, client) = Make(Visitor);
        client.SetVisitorToken("c-1", "stored-earlier");
        await chat.GetMessagesAsync("c-1");
        await chat.GetMessagesAsync("c-2");
        Assert.Equal("stored-earlier", Token(stub.Seen[0]));
        Assert.Null(Token(stub.Seen[1]));
        client.ClearVisitorToken("c-1");
        Assert.Null(client.GetVisitorToken("c-1"));
    }

    [Fact]
    public async Task Operators_SendNoVisitorToken()
    {
        var (stub, chat, _) = Make(new ErghiConfig { ApiUrl = "http://erghi.test", ClientId = "cid", ClientSecret = "s" });
        await chat.SendMessageAsync("c-1", new SendMessageRequest("agent reply"));
        Assert.Equal("/api/v1/agent/conversations/c-1/messages", stub.Seen[0].RequestUri!.AbsolutePath);
        Assert.Null(Token(stub.Seen[0]));
    }

    [Fact]
    public async Task AKeyClientThatCreatedTheConversation_ActsAsItsVisitor()
    {
        var (stub, chat, _) = Make(new ErghiConfig { ApiUrl = "http://erghi.test", ClientId = "cid", ClientSecret = "s" });
        await chat.CreateConversationAsync(new CreateConversationRequest("wd-1"));
        await chat.GetMessagesAsync("c-1");
        Assert.Equal("/api/conversations/c-1/messages", stub.Seen[1].RequestUri!.AbsolutePath);
        Assert.Equal("vt-secret", Token(stub.Seen[1]));
    }

    private static async Task Swallow(Func<Task> call)
    {
        try { await call(); } catch (Exception) { }
    }

    [Fact]
    public async Task ApiKey_RoutesContactsLabelsAndNotesToTheKeyEndpoints()
    {
        var stub = new Stub();
        var http = new HttpClient(stub) { BaseAddress = new Uri("http://erghi.test/") };
        var client = new ErghiClient(new ErghiConfig { ApiUrl = "http://erghi.test", ClientId = "cid", ClientSecret = "s" });
        var contacts = new ContactsResource(http, client);
        var inbox = new InboxResource(http, client);

        // The stub's canned body does not match these shapes; only the paths matter here.
        await Swallow(() => contacts.ListAsync(search: "ann"));
        await Swallow(() => inbox.GetConversationLabelsAsync("c-1"));
        await Swallow(() => inbox.ListNotesAsync("c-1"));
        await Assert.ThrowsAsync<Errors.ErghiException>(() => contacts.ListAsync(blocked: true));

        Assert.Equal("/api/v1/agent/contacts", stub.Seen[0].RequestUri!.AbsolutePath);
        Assert.Equal("/api/v1/agent/conversations/c-1/labels", stub.Seen[1].RequestUri!.AbsolutePath);
        Assert.Equal("/api/v1/agent/conversations/c-1/notes", stub.Seen[2].RequestUri!.AbsolutePath);
    }
}
