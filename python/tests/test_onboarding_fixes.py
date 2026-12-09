"""Identity token, Standard Webhooks verify, URL defaults, widget/KB/webhook routes."""

import base64
import hashlib
import hmac
import json
import warnings

import httpx
import pytest

from erghi import ErghiClient, create_identity_token, generate_identity_hash
from erghi import verify_webhook_signature

IDENTITY_SECRET = "whsec_testSecretKey1234567890abcdef"


def _b64d(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


def test_identity_token_is_hs256_with_whole_secret_as_key() -> None:
    token = create_identity_token("u1", IDENTITY_SECRET, claims={"email": "a@b.c"}, now=1000)
    head, body, sig = token.split(".")
    assert json.loads(_b64d(head)) == {"alg": "HS256", "typ": "JWT"}
    claims = json.loads(_b64d(body))
    assert claims["sub"] == "u1" and claims["exp"] == 4600 and claims["email"] == "a@b.c"
    expected = hmac.new(IDENTITY_SECRET.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest()
    assert _b64d(sig) == expected


def test_identity_token_rejects_over_24h() -> None:
    with pytest.raises(ValueError):
        create_identity_token("u", IDENTITY_SECRET, expires_in_seconds=86401)


def test_generate_identity_hash_is_deprecated() -> None:
    with pytest.warns(DeprecationWarning):
        generate_identity_hash("v", IDENTITY_SECRET)


def _signed(body: str, ts: int):
    key = base64.b64encode(b"k" * 24).decode()
    secret = "whsec_" + key
    sig = base64.b64encode(
        hmac.new(b"k" * 24, f"msg_1.{ts}.{body}".encode(), hashlib.sha256).digest()
    ).decode()
    headers = {"webhook-id": "msg_1", "webhook-timestamp": str(ts), "webhook-signature": "v1," + sig}
    return secret, headers


def test_verify_webhook_signature_uses_real_headers() -> None:
    import time

    ts = int(time.time())
    secret, headers = _signed('{"a":1}', ts)
    assert verify_webhook_signature('{"a":1}', headers, secret) is True
    assert verify_webhook_signature('{"a":2}', headers, secret) is False
    assert verify_webhook_signature(b'{"a":1}', headers, secret) is True


def test_legacy_string_signature_still_runs_but_warns() -> None:
    sig = hmac.new(b"s", b"body", hashlib.sha256).hexdigest()
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        assert verify_webhook_signature("body", sig, "s") is True
    assert any(issubclass(x.category, DeprecationWarning) for x in w)


def test_default_urls() -> None:
    c = ErghiClient()
    assert c.api_url == "https://api.erghi.ai" and c.ws_url == "https://api.erghi.ai"
    c2 = ErghiClient(api_url="http://localhost:5080/")
    assert c2.api_url == "http://localhost:5080" and c2.ws_url == "http://localhost:5080"
    assert ErghiClient(api_url="http://a", ws_url="ws://b").ws_url == "ws://b"


@pytest.mark.asyncio
async def test_widget_kb_webhook_routes() -> None:
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.method, request.url.path, request.url.query.decode(), request.content))
        return httpx.Response(200, json={"id": "x", "secret": "whsec_abc"})

    c = ErghiClient(api_url="http://t", access_token="tok")
    c._http_client = httpx.AsyncClient(base_url="http://t", transport=httpx.MockTransport(handler))
    await c.chat.create_widget("W", "w", allowed_domains=["https://shop.example.com"])
    await c.knowledge.add_document("T", "C")
    await c.knowledge.search("refund")
    hook = await c.webhooks.create("https://x.test/h", ["conversation.created"])
    assert hook["secret"] == "whsec_abc"
    assert seen[0][:2] == ("POST", "/api/widgets")
    assert json.loads(seen[0][3])["configuration"]["allowedDomains"] == ["https://shop.example.com"]
    assert seen[1][:2] == ("POST", "/api/v1/rag/documents/ingest")
    assert seen[2][:3] == ("GET", "/api/v1/rag/search", "query=refund")
    assert json.loads(seen[3][3]) == {"url": "https://x.test/h", "eventTypes": ["conversation.created"]}
