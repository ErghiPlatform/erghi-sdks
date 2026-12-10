namespace Erghi.SDK.Errors;

/// <summary>
/// Base exception for all Erghi SDK errors.
/// </summary>
public class ErghiException : Exception
{
    public string Code { get; }
    public int? StatusCode { get; }
    public object? Details { get; }

    /// <summary>The platform's machine code for an error that came from an HTTP response (for example
    /// <c>file_too_large</c>, <c>offer_taken</c>, <c>plan_required</c>, or the status default such as
    /// <c>unauthorized</c> when the body had none). Compare it with <see cref="ErrorCodes"/>. Null for errors the SDK
    /// raises itself (network, hub, argument checks), which use <see cref="Code"/>.</summary>
    public string? ServerCode { get; init; }

    /// <summary>Per-field messages of a <c>validation_failed</c> response, or null.</summary>
    public IReadOnlyDictionary<string, string[]>? Errors { get; init; }

    /// <summary>The other top-level fields of the error body (<c>limit</c>, <c>maxBytes</c>, <c>requiredScope</c>,
    /// <c>correlationId</c>, ...), or null when the error did not come from a response.</summary>
    public IReadOnlyDictionary<string, System.Text.Json.JsonElement>? Extras { get; init; }

    /// <summary>Alias of <see cref="StatusCode"/>.</summary>
    public int? Status => StatusCode;

    public ErghiException(string message, string code, int? statusCode = null, object? details = null)
        : base(message)
    {
        Code = code;
        StatusCode = statusCode;
        Details = details;
    }
}

/// <summary>Thrown when authentication fails (401).</summary>
public sealed class AuthenticationException : ErghiException
{
    public AuthenticationException(string message = "Authentication failed")
        : base(message, "AUTHENTICATION_ERROR", 401) { }
}

/// <summary>Thrown when request validation fails (400).</summary>
public sealed class ValidationException : ErghiException
{
    public ValidationException(string message, object? errors = null)
        : base(message, "VALIDATION_ERROR", 400, errors) { }
}

/// <summary>Thrown when rate limit is exceeded (429).</summary>
public sealed class RateLimitException : ErghiException
{
    public int? RetryAfter { get; }

    public RateLimitException(string message = "Rate limit exceeded", int? retryAfter = null)
        : base(message, "RATE_LIMIT_ERROR", 429)
    {
        RetryAfter = retryAfter;
    }
}

/// <summary>Thrown when a resource is not found (404).</summary>
public sealed class NotFoundException : ErghiException
{
    public NotFoundException(string message = "Resource not found")
        : base(message, "NOT_FOUND", 404) { }
}

/// <summary>Thrown when a network or HTTP transport error occurs.</summary>
public sealed class NetworkException : ErghiException
{
    public NetworkException(string message, Exception? inner = null)
        : base(message, "NETWORK_ERROR", null, inner?.Message) { }
}

/// <summary>
/// A reply-engine call the platform refused with a machine-readable code, for example 409 <c>turn_closed</c>,
/// <c>turn_superseded</c>, <c>handoff_unavailable</c>, <c>human_engaged</c>, <c>conversation_closed</c>, <c>not_held</c>,
/// 403 <c>configure_ai_required</c>. <see cref="ErghiException.Code"/> is that code; <see cref="Reason"/> is the
/// close reason when the platform gives one.
/// </summary>
public sealed class ErghiApiException : ErghiException
{
    public string? Reason { get; }

    public ErghiApiException(string message, string code, int statusCode, string? reason = null, object? details = null)
        : base(message, code, statusCode, details)
    {
        Reason = reason;
    }
}

internal static class ErrorFactory
{
    /// <summary>
    /// The exception for a failed response. Mapping by status is unchanged (401 authentication, 400 validation, 404 not
    /// found, 429 rate limit, anything else <see cref="ErghiException"/>, or <see cref="ErghiApiException"/> when
    /// <paramref name="serverCodes"/> is set); every one now carries the parsed envelope.
    /// </summary>
    internal static ErghiException From(int status, string? body, System.Net.Http.Headers.HttpResponseHeaders? headers, bool serverCodes = false)
    {
        var env = ErrorEnvelope.Parse(status, body, headers);
        var msg = env.Message;
        if (serverCodes && status is not (401 or 404 or 429 or 400))
        {
            string? reason = null;
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(body ?? "");
                if (doc.RootElement.TryGetProperty("reason", out var r) && r.ValueKind == System.Text.Json.JsonValueKind.String) reason = r.GetString();
            }
            catch (System.Text.Json.JsonException) { }
            return new ErghiApiException(msg, env.Code, status, reason, body) { ServerCode = env.Code, Errors = env.Errors, Extras = env.Extras };
        }
        return status switch
        {
            401 => new AuthenticationException(msg) { ServerCode = env.Code, Errors = env.Errors, Extras = env.Extras },
            400 => new ValidationException(msg, body) { ServerCode = env.Code, Errors = env.Errors, Extras = env.Extras },
            404 => new NotFoundException(msg) { ServerCode = env.Code, Errors = env.Errors, Extras = env.Extras },
            429 => new RateLimitException(msg, env.RetryAfter) { ServerCode = env.Code, Errors = env.Errors, Extras = env.Extras },
            _ => new ErghiException(msg, "HTTP_ERROR", status, body) { ServerCode = env.Code, Errors = env.Errors, Extras = env.Extras },
        };
    }
}
