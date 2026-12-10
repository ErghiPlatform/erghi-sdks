using System.Net;
using System.Text;
using System.Text.Json;
using Erghi.SDK.Errors;
using Erghi.SDK.Resources;
using Xunit;

namespace Erghi.SDK.Tests;

/// <summary>The error envelope: new shape, old shapes, empty bodies, 429 retryAfter, OAuth token errors, code constants.</summary>
public class ErrorEnvelopeTests
{
    private sealed class Stub(HttpStatusCode status, string? body, string? retryAfterHeader = null) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var response = new HttpResponseMessage(status);
            if (body is not null) response.Content = new StringContent(body, Encoding.UTF8, "application/json");
            if (retryAfterHeader is not null) response.Headers.TryAddWithoutValidation("Retry-After", retryAfterHeader);
            return Task.FromResult(response);
        }
    }

    private static async Task<ErghiException> Fail(int status, string? body, string? retryAfter = null, bool serverCodes = false)
    {
        var http = new HttpClient(new Stub((HttpStatusCode)status, body, retryAfter)) { BaseAddress = new Uri("http://erghi.test/") };
        return await Assert.ThrowsAnyAsync<ErghiException>(() =>
            ApiCall.SendAsync(http, HttpMethod.Get, "/x", null, CancellationToken.None, serverCodes));
    }

    [Fact]
    public async Task New_envelope_exposes_code_message_status_and_extras()
    {
        const string sentence = "That file is too large. Attachments can be up to 25 MB.";
        var ex = await Fail(413, $$"""{"error":"{{sentence}}","message":"{{sentence}}","code":"file_too_large","maxBytes":26214400}""");
        Assert.Equal(ErrorCodes.FileTooLarge, ex.ServerCode);
        Assert.Equal(sentence, ex.Message);
        Assert.Equal(413, ex.Status);
        Assert.Equal(26214400, ex.Extras!["maxBytes"].GetInt32());
    }

    [Fact]
    public async Task Validation_failed_exposes_field_errors()
    {
        var ex = await Fail(400, """{"error":"Name is required.","message":"Name is required.","code":"validation_failed","errors":{"name":["Name is required."]}}""");
        Assert.IsType<ValidationException>(ex);
        Assert.Equal(ErrorCodes.ValidationFailed, ex.ServerCode);
        Assert.Equal(["Name is required."], ex.Errors!["name"]);
    }

    [Fact]
    public async Task Old_shape_with_error_as_code_still_works()
    {
        var ex = await Fail(404, """{"error":"site_not_found","message":"Site not found."}""");
        Assert.IsType<NotFoundException>(ex);
        Assert.Equal("site_not_found", ex.ServerCode);
        Assert.Equal("Site not found.", ex.Message);
    }

    [Fact]
    public async Task Old_uppercase_billing_code_is_lowercased()
    {
        var ex = await Fail(500, """{"error":"UNKNOWN_PROVIDER"}""");
        Assert.Equal("unknown_provider", ex.ServerCode);
    }

    [Fact]
    public async Task ProblemDetails_is_read()
    {
        var ex = await Fail(400, """{"title":"One or more validation errors occurred.","status":400,"errors":{"email":["Invalid"]}}""");
        Assert.Equal("One or more validation errors occurred.", ex.Message);
        Assert.Equal(["Invalid"], ex.Errors!["email"]);
        Assert.Equal(ErrorCodes.BadRequest, ex.ServerCode);
    }

    [Theory]
    [InlineData(400, "bad_request")]
    [InlineData(401, "unauthorized")]
    [InlineData(402, "payment_required")]
    [InlineData(403, "forbidden")]
    [InlineData(404, "not_found")]
    [InlineData(405, "method_not_allowed")]
    [InlineData(409, "conflict")]
    [InlineData(413, "payload_too_large")]
    [InlineData(415, "unsupported_media_type")]
    [InlineData(422, "unprocessable_entity")]
    [InlineData(429, "rate_limited")]
    [InlineData(500, "internal_error")]
    [InlineData(502, "bad_gateway")]
    [InlineData(503, "service_unavailable")]
    public async Task Empty_body_gets_the_status_default_code(int status, string code)
    {
        foreach (var body in new string?[] { null, "", "<html>x</html>" })
        {
            var ex = await Fail(status, body);
            Assert.Equal(code, ex.ServerCode);
            Assert.Equal(status, ex.StatusCode);
            Assert.False(string.IsNullOrEmpty(ex.Message));
        }
    }

    [Fact]
    public async Task Rate_limit_reads_retryAfter_from_body_then_header()
    {
        var fromBody = Assert.IsType<RateLimitException>(await Fail(429, """{"error":"Rate limit exceeded","message":"Rate limit exceeded","code":"rate_limited","retryAfter":17}"""));
        Assert.Equal(17, fromBody.RetryAfter);
        Assert.Equal(ErrorCodes.RateLimited, fromBody.ServerCode);
        var fromHeader = Assert.IsType<RateLimitException>(await Fail(429, """{"error":"slow"}""", "9"));
        Assert.Equal(9, fromHeader.RetryAfter);
    }

    [Fact]
    public async Task Reply_engine_errors_keep_the_code_and_camel_case_humanName()
    {
        var ex = Assert.IsType<ErghiApiException>(await Fail(409, """{"error":"Sam is handling this.","code":"human_engaged","human_name":"Sam"}""", serverCodes: true));
        Assert.Equal("human_engaged", ex.Code);
        Assert.Equal("Sam", ex.Extras!["humanName"].GetString());
    }

    [Fact]
    public void OAuth_token_error_shape_is_read_as_the_oauth_code()
    {
        var env = ErrorEnvelope.Parse(401, """{"error":"invalid_client","error_description":"Invalid client credentials.","message":"Invalid client credentials.","code":"invalid_client"}""");
        Assert.Equal("invalid_client", env.Code);
        Assert.Equal("Invalid client credentials.", env.Message);
        Assert.Empty(env.Extras);
        var only = ErrorEnvelope.Parse(400, """{"error":"unsupported_grant_type","error_description":"Only client_credentials."}""");
        Assert.Equal("unsupported_grant_type", only.Code);
        Assert.Equal("Only client_credentials.", only.Message);
    }

    [Fact]
    public async Task Client_credentials_exchange_throws_AuthenticationException_with_the_oauth_code()
    {
        var handler = new Stub(HttpStatusCode.Unauthorized, """{"error":"invalid_client","error_description":"Invalid client credentials.","message":"Invalid client credentials.","code":"invalid_client"}""");
        var source = new Erghi.SDK.Auth.ClientCredentialsTokenSource("http://erghi.test", "a", "b", handler);
        var ex = await Assert.ThrowsAsync<AuthenticationException>(() => source.GetAsync(CancellationToken.None));
        Assert.Equal("invalid_client", ex.ServerCode);
        Assert.Contains("Invalid client credentials.", ex.Message);
    }

    [Fact]
    public void Code_constants_match_scripts_error_codes_json()
    {
        var spec = JsonDocument.Parse(File.ReadAllText(SpecPath())).RootElement;
        var expected = spec.GetProperty("codes").EnumerateObject().Select(p => p.Value.GetString()!).OrderBy(x => x).ToArray();
        Assert.Equal(expected, ErrorCodes.All.OrderBy(x => x).ToArray());
        foreach (var kv in spec.GetProperty("statusDefaults").EnumerateObject())
            Assert.Equal(kv.Value.GetString(), ErrorEnvelope.StatusDefaultCodes[int.Parse(kv.Name)]);
    }

    private static string SpecPath()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "scripts", "error-codes.json"))) dir = dir.Parent;
        return Path.Combine(dir!.FullName, "scripts", "error-codes.json");
    }
}
