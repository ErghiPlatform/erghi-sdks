namespace Erghi.SDK;

using System.Security.Cryptography;
using System.Text;

/// <summary>
/// HMAC utilities for server-side visitor identity verification and webhook signature
/// validation. These are static, stateless helpers — they do not require an <see cref="ErghiClient"/>
/// instance and must only be called from your backend.
/// Keep your <c>WidgetSecretKey</c> / workspace webhook secret on the server — never expose it to clients.
/// </summary>
public static class ErghiHmac
{
    /// <summary>
    /// Generates an HMAC-SHA256 hex digest of the <paramref name="visitorId"/> using the
    /// workspace's <c>WidgetSecretKey</c>.
    /// </summary>
    /// <remarks>
    /// Call this server-side when a user is logged in, then pass the resulting hash together with
    /// the <paramref name="visitorId"/> to the Erghi widget so the backend can verify the visitor's
    /// identity without trusting an unauthenticated client-supplied ID.
    /// </remarks>
    /// <param name="visitorId">Your system's user/visitor identifier.</param>
    /// <param name="secretKey">The <c>whsec_…</c> secret from the Erghi Admin Portal.</param>
    /// <returns>Lowercase hex-encoded HMAC-SHA256 digest (64 characters).</returns>
    [Obsolete("Superseded by signed identity tokens (CreateIdentityToken); the hash still works for GUID visitor ids.")]
    public static string GenerateIdentityHash(string visitorId, string secretKey)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(visitorId);
        ArgumentException.ThrowIfNullOrWhiteSpace(secretKey);
        return HexHmac(visitorId, secretKey);
    }

    private static string HexHmac(string message, string key)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(key));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(message))).ToLowerInvariant();
    }

    /// <summary>
    /// Signs the JWT identity token the widget (<c>identityToken</c>) and conversation creation accept.
    /// HS256, claims <c>sub</c>, <c>iat</c> and <c>exp</c> (at most 24 hours ahead; the server rejects longer).
    /// The key is the widget identity secret used as the WHOLE string, exactly as shown, including its
    /// <c>whsec_</c> prefix (it is not base64-decoded). Extra <paramref name="claims"/> become
    /// <c>identity.&lt;name&gt;</c> in integration bindings. Server-side only.
    /// </summary>
    public static string CreateIdentityToken(
        string subject, string secret, TimeSpan? lifetime = null,
        IReadOnlyDictionary<string, object>? claims = null, DateTimeOffset? now = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(subject);
        ArgumentException.ThrowIfNullOrWhiteSpace(secret);
        var life = lifetime ?? TimeSpan.FromHours(1);
        if (life <= TimeSpan.Zero || life > TimeSpan.FromHours(24))
            throw new ArgumentOutOfRangeException(nameof(lifetime), "Lifetime must be between 1 second and 24 hours.");

        var issued = (now ?? DateTimeOffset.UtcNow).ToUnixTimeSeconds();
        var payload = new Dictionary<string, object>(claims ?? new Dictionary<string, object>())
        {
            ["sub"] = subject,
            ["iat"] = issued,
            ["exp"] = issued + (long)life.TotalSeconds,
        };
        var header = B64Url(Encoding.UTF8.GetBytes("{\"alg\":\"HS256\",\"typ\":\"JWT\"}"));
        var body = B64Url(System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(payload));
        var input = header + "." + body;
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return input + "." + B64Url(hmac.ComputeHash(Encoding.ASCII.GetBytes(input)));
    }

    private static string B64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    /// <summary>
    /// Verifies an incoming Erghi webhook delivery (Standard Webhooks): headers <c>webhook-id</c>,
    /// <c>webhook-timestamp</c> and <c>webhook-signature</c>, signature <c>v1,</c> + base64 HMAC-SHA256 of
    /// <c>{id}.{timestamp}.{rawBody}</c> keyed with the base64 bytes after <c>whsec_</c>. Pass the RAW body.
    /// </summary>
    public static bool VerifyWebhookSignature(string payload, Func<string, string?> header, string secret)
    {
        if (string.IsNullOrEmpty(payload) || string.IsNullOrEmpty(secret)) return false;
        try
        {
            return ErghiWebhooks.TryVerify(
                secret, header("webhook-id"), header("webhook-timestamp"), header("webhook-signature"), payload);
        }
        catch (ArgumentException)
        {
            return false;
        }
    }

    /// <summary>
    /// Legacy body-only check against <c>X-Erghi-Signature</c>.
    /// </summary>
    /// <remarks>
    /// Obsolete: the server never sends that header, so this cannot verify a real delivery. Use the
    /// overload that takes a header lookup. Always verify before processing.
    /// </summary>
    /// <remarks>
    /// Erghi signs webhook payloads with <c>HMAC-SHA256(rawBody, webhookSecret)</c> and sends the
    /// result in the <c>X-Erghi-Signature</c> request header. Always verify before processing.
    /// </remarks>
    /// <param name="payload">The raw request body string (do not deserialize JSON first).</param>
    /// <param name="signature">The value of the <c>X-Erghi-Signature</c> header.</param>
    /// <param name="secret">Your workspace webhook secret.</param>
    /// <returns><see langword="true"/> if the signature is valid.</returns>
    [Obsolete("The server signs with Standard Webhooks headers; use VerifyWebhookSignature(payload, header, secret).")]
    public static bool VerifyWebhookSignature(string payload, string signature, string secret)
    {
        if (string.IsNullOrEmpty(payload) || string.IsNullOrEmpty(signature) || string.IsNullOrEmpty(secret))
        {
            return false;
        }

        try
        {
            var expected = HexHmac(payload, secret);
            return CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(expected),
                Encoding.UTF8.GetBytes(signature.ToLowerInvariant())
            );
        }
        catch
        {
            return false;
        }
    }
}
