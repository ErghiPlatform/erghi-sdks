using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Erghi.SDK.Errors;

/// <summary>
/// A parsed error response. The platform's envelope is
/// <c>{ error: &lt;sentence&gt;, message: &lt;same&gt;, code: &lt;snake_case&gt;, errors?: {field: [msgs]}, ...camelCase extras }</c>
/// (<c>docs/API_CONVENTIONS.md</c> in the Erghi repo). <see cref="Parse"/> also reads the shapes production served before it:
/// <c>{ error: "&lt;code&gt;", message }</c>, <c>{ error: "&lt;sentence&gt;" }</c>, ProblemDetails (<c>title</c> / <c>detail</c>),
/// GoTrue (<c>msg</c> / <c>error_description</c>), an upper-case billing code and an empty body. The OAuth token endpoint
/// keeps RFC 6749: <c>error</c> is the OAuth code and <c>error_description</c> its text; <c>code</c> carries the same value.
/// </summary>
public sealed record ErrorEnvelope(
    string Code,
    string Message,
    IReadOnlyDictionary<string, string[]>? Errors,
    int? RetryAfter,
    IReadOnlyDictionary<string, JsonElement> Extras)
{
    /// <summary>The code an error with no (or an unreadable) body gets, by HTTP status.</summary>
    public static readonly IReadOnlyDictionary<int, string> StatusDefaultCodes = new Dictionary<int, string>
    {
        [400] = ErrorCodes.BadRequest,
        [401] = ErrorCodes.Unauthorized,
        [402] = ErrorCodes.PaymentRequired,
        [403] = ErrorCodes.Forbidden,
        [404] = ErrorCodes.NotFound,
        [405] = ErrorCodes.MethodNotAllowed,
        [409] = ErrorCodes.Conflict,
        [413] = ErrorCodes.PayloadTooLarge,
        [415] = ErrorCodes.UnsupportedMediaType,
        [422] = ErrorCodes.UnprocessableEntity,
        [429] = ErrorCodes.RateLimited,
        [500] = ErrorCodes.InternalError,
        [502] = ErrorCodes.BadGateway,
        [503] = ErrorCodes.ServiceUnavailable,
    };

    private static readonly Regex MachineLower = new("^[a-z][a-z0-9_]*$", RegexOptions.Compiled);
    private static readonly Regex MachineUpper = new("^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$", RegexOptions.Compiled);
    private static readonly HashSet<string> KnownKeys = ["error", "message", "code", "errors", "error_description", "retryAfter"];

    /// <summary>The code for a status with no body: the table above, else <c>bad_request</c> (4xx) or <c>internal_error</c>.</summary>
    public static string DefaultCodeForStatus(int status) =>
        StatusDefaultCodes.TryGetValue(status, out var code) ? code : status >= 500 ? ErrorCodes.InternalError : ErrorCodes.BadRequest;

    /// <summary>Reads an error response of any known shape; never throws. <paramref name="body"/> may be empty or not JSON.</summary>
    public static ErrorEnvelope Parse(int status, string? body, HttpResponseHeaders? headers = null)
    {
        JsonElement root = default;
        var isObject = false;
        if (!string.IsNullOrWhiteSpace(body))
        {
            try
            {
                using var doc = JsonDocument.Parse(body);
                root = doc.RootElement.Clone();
                isObject = root.ValueKind == JsonValueKind.Object;
            }
            catch (JsonException) { }
        }

        string? Text(string key) =>
            isObject && root.TryGetProperty(key, out var p) && p.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(p.GetString())
                ? p.GetString()
                : null;

        var bodyMessage = Text("message");
        var bodyError = Text("error");
        var description = Text("error_description");

        // Old shapes carry the code in `error`: { error: "site_not_found", message: "..." }, an upper-case billing code
        // (UNKNOWN_PROVIDER), and the OAuth token endpoint (`error` is the OAuth code).
        var code = Text("code");
        if (code is null && bodyError is not null && (MachineLower.IsMatch(bodyError) || MachineUpper.IsMatch(bodyError)))
            code = bodyError;
        code = code?.ToLowerInvariant();
        if (code is null || !MachineLower.IsMatch(code)) code = DefaultCodeForStatus(status);

        var message = description ?? bodyMessage ?? bodyError ?? Text("detail") ?? Text("title") ?? Text("msg") ?? $"HTTP {status}";

        Dictionary<string, string[]>? errors = null;
        if (isObject && root.TryGetProperty("errors", out var errs) && errs.ValueKind == JsonValueKind.Object)
        {
            errors = [];
            foreach (var field in errs.EnumerateObject())
            {
                if (field.Value.ValueKind == JsonValueKind.Array)
                    errors[field.Name] = field.Value.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString()!).ToArray();
                else if (field.Value.ValueKind == JsonValueKind.String)
                    errors[field.Name] = [field.Value.GetString()!];
            }
            if (errors.Count == 0) errors = null;
        }

        var extras = new Dictionary<string, JsonElement>();
        if (isObject)
        {
            var hasHumanName = root.TryGetProperty("humanName", out _);
            foreach (var prop in root.EnumerateObject())
            {
                if (KnownKeys.Contains(prop.Name)) continue;
                // Reply-engine errors used human_name before the envelope; they say humanName now.
                extras[prop.Name == "human_name" && !hasHumanName ? "humanName" : prop.Name] = prop.Value;
            }
        }

        int? retryAfter = null;
        if (isObject && root.TryGetProperty("retryAfter", out var ra) && ra.ValueKind == JsonValueKind.Number && ra.TryGetDouble(out var seconds))
            retryAfter = (int)seconds;
        else if (headers?.RetryAfter?.Delta is { } delta)
            retryAfter = (int)delta.TotalSeconds;

        return new ErrorEnvelope(code, message, errors, retryAfter, extras);
    }
}
