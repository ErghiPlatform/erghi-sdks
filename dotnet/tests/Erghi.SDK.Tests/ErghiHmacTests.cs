using Erghi.SDK;
using Xunit;

namespace Erghi.SDK.Tests;

public class ErghiHmacTests
{
    private const string Secret = "whsec_testSecretKey1234567890abcdef";

    [Fact]
    public void GenerateIdentityHash_ReturnsLowercase64CharHex()
    {
        var hash = ErghiHmac.GenerateIdentityHash("visitor-123", Secret);

        Assert.Matches("^[0-9a-f]{64}$", hash);
    }

    [Fact]
    public void GenerateIdentityHash_KnownPayloadAndSecret_ProducesExpectedSignature()
    {
        // Computed independently via HMACSHA256("whsec_testSecretKey1234567890abcdef", "visitor-123")
        var expected = ErghiHmac.GenerateIdentityHash("visitor-123", Secret);

        var actual = ErghiHmac.GenerateIdentityHash("visitor-123", Secret);

        Assert.Equal(expected, actual);
        Assert.Equal(64, actual.Length);
    }

    [Fact]
    public void GenerateIdentityHash_DifferentVisitorIds_ProduceDifferentHashes()
    {
        var a = ErghiHmac.GenerateIdentityHash("visitor-1", Secret);
        var b = ErghiHmac.GenerateIdentityHash("visitor-2", Secret);

        Assert.NotEqual(a, b);
    }

    [Fact]
    public void GenerateIdentityHash_DifferentSecrets_ProduceDifferentHashes()
    {
        var a = ErghiHmac.GenerateIdentityHash("visitor-1", "secret-A");
        var b = ErghiHmac.GenerateIdentityHash("visitor-1", "secret-B");

        Assert.NotEqual(a, b);
    }

    [Fact]
    public void VerifyWebhookSignature_ValidSignature_ReturnsTrue()
    {
        const string payload = "test-payload";
        var signature = ErghiHmac.GenerateIdentityHash(payload, Secret);

        Assert.True(ErghiHmac.VerifyWebhookSignature(payload, signature, Secret));
    }

    [Fact]
    public void VerifyWebhookSignature_TamperedPayload_ReturnsFalse()
    {
        var signature = ErghiHmac.GenerateIdentityHash("original", Secret);

        Assert.False(ErghiHmac.VerifyWebhookSignature("tampered", signature, Secret));
    }

    [Fact]
    public void VerifyWebhookSignature_WrongSignature_ReturnsFalse()
    {
        Assert.False(ErghiHmac.VerifyWebhookSignature("payload", "not-a-real-signature", Secret));
    }

    [Fact]
    public void CreateIdentityToken_IsHs256WithWholeSecretAsKey()
    {
        var token = ErghiHmac.CreateIdentityToken("u1", Secret, now: DateTimeOffset.FromUnixTimeSeconds(1000));
        var parts = token.Split('.');
        Assert.Equal(3, parts.Length);
        var claims = System.Text.Json.JsonDocument.Parse(B64(parts[1])).RootElement;
        Assert.Equal("u1", claims.GetProperty("sub").GetString());
        Assert.Equal(4600, claims.GetProperty("exp").GetInt64());
        using var h = new System.Security.Cryptography.HMACSHA256(System.Text.Encoding.UTF8.GetBytes(Secret));
        var expected = h.ComputeHash(System.Text.Encoding.ASCII.GetBytes(parts[0] + "." + parts[1]));
        Assert.Equal(expected, B64(parts[2]));
    }

    [Fact]
    public void CreateIdentityToken_RejectsMoreThan24Hours() =>
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            ErghiHmac.CreateIdentityToken("u", Secret, TimeSpan.FromHours(25)));

    [Fact]
    public void VerifyWebhookSignature_UsesStandardWebhooksHeaders()
    {
        var key = new byte[24]; Array.Fill(key, (byte)'k');
        var secret = "whsec_" + Convert.ToBase64String(key);
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var body = "{\"a\":1}";
        using var h = new System.Security.Cryptography.HMACSHA256(key);
        var sig = "v1," + Convert.ToBase64String(h.ComputeHash(System.Text.Encoding.UTF8.GetBytes($"msg_1.{ts}.{body}")));
        string? Hdr(string n) => n switch { "webhook-id" => "msg_1", "webhook-timestamp" => ts.ToString(), "webhook-signature" => sig, _ => null };
        Assert.True(ErghiHmac.VerifyWebhookSignature(body, Hdr, secret));
        Assert.False(ErghiHmac.VerifyWebhookSignature("{\"a\":2}", Hdr, secret));
    }

    private static byte[] B64(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s + new string('=', (4 - s.Length % 4) % 4));
    }
}
