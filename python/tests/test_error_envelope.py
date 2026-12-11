"""Error envelope: new shape, old shapes, empty bodies, 429 retryAfter, OAuth token errors, code constants."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

from erghi import (
    STATUS_DEFAULT_CODES,
    ApiError,
    AuthenticationError,
    ErghiClient,
    NotFoundError,
    RateLimitError,
    ValidationError,
    error_codes,
    parse_error_envelope,
)

SPEC = json.loads((Path(__file__).resolve().parents[2] / "scripts" / "error-codes.json").read_text())


async def _fail(status: int, body=None, headers=None, *, content: bytes | None = None, path="/x"):
    def handler(request: httpx.Request) -> httpx.Response:
        if content is not None:
            return httpx.Response(status, content=content, headers=headers)
        if body is None:
            return httpx.Response(status, headers=headers)
        return httpx.Response(status, json=body, headers=headers)

    client = ErghiClient(api_url="http://x.test", access_token="t")
    client._http_client = httpx.AsyncClient(base_url="http://x.test", transport=httpx.MockTransport(handler))
    try:
        await client.request("GET", path)
    except Exception as e:  # noqa: BLE001 - the test inspects whatever is raised
        return e
    finally:
        await client._http_client.aclose()
    raise AssertionError("expected an error")


@pytest.mark.asyncio
async def test_new_envelope_code_message_extras():
    sentence = "That file is too large. Attachments can be up to 25 MB."
    err = await _fail(413, {"error": sentence, "message": sentence, "code": "file_too_large", "maxBytes": 26214400})
    assert isinstance(err, ApiError)
    assert err.error_code == error_codes.FILE_TOO_LARGE
    assert err.message == sentence
    assert err.status == 413 and err.status_code == 413
    assert err.extras == {"maxBytes": 26214400}


@pytest.mark.asyncio
async def test_validation_failed_exposes_field_errors():
    body = {"error": "Name is required.", "message": "Name is required.", "code": "validation_failed",
            "errors": {"name": ["Name is required."]}}
    err = await _fail(400, body)
    assert isinstance(err, ValidationError)
    assert err.error_code == error_codes.VALIDATION_FAILED
    assert err.errors == {"name": ["Name is required."]}
    assert err.details == {"name": ["Name is required."]}


@pytest.mark.asyncio
async def test_old_shape_with_error_as_code():
    err = await _fail(404, {"error": "site_not_found", "message": "Site not found."})
    assert isinstance(err, NotFoundError)
    assert err.error_code == "site_not_found"
    assert err.message == "Site not found."


@pytest.mark.asyncio
async def test_old_uppercase_billing_code_is_lowercased():
    err = await _fail(500, {"error": "UNKNOWN_PROVIDER"})
    assert err.error_code == "unknown_provider"


@pytest.mark.asyncio
async def test_problem_details_validation():
    err = await _fail(400, {"title": "One or more validation errors occurred.", "status": 400,
                            "errors": {"email": ["Invalid"]}})
    assert isinstance(err, ValidationError)
    assert err.message == "One or more validation errors occurred."
    assert err.errors == {"email": ["Invalid"]}
    assert err.error_code == "bad_request"


@pytest.mark.asyncio
@pytest.mark.parametrize("status,code", sorted(STATUS_DEFAULT_CODES.items()))
async def test_empty_body_gets_status_default_code(status, code):
    err = await _fail(status)
    assert err.error_code == code
    assert err.status_code == status
    assert err.message


@pytest.mark.asyncio
async def test_non_json_body_gets_status_default_code():
    err = await _fail(502, content=b"<html>Bad gateway</html>")
    assert err.error_code == "bad_gateway"


@pytest.mark.asyncio
async def test_rate_limited_reads_retry_after_from_body_then_header_then_default():
    err = await _fail(429, {"error": "Rate limit exceeded", "message": "Rate limit exceeded",
                            "code": "rate_limited", "retryAfter": 17})
    assert isinstance(err, RateLimitError)
    assert err.retry_after == 17 and err.error_code == "rate_limited"
    assert (await _fail(429, {"error": "slow"}, {"Retry-After": "9"})).retry_after == 9
    assert (await _fail(429)).retry_after == 60


def test_human_name_is_camel_cased_in_extras():
    env = parse_error_envelope(409, {"error": "x", "code": "human_engaged", "human_name": "Sam"})
    assert env.extras == {"humanName": "Sam"}


def test_oauth_token_error_shape():
    oauth = {"error": "invalid_client", "error_description": "Invalid client credentials.",
             "message": "Invalid client credentials.", "code": "invalid_client"}
    env = parse_error_envelope(401, oauth)
    assert env.code == "invalid_client"
    assert env.message == "Invalid client credentials."
    assert env.extras == {}
    only = parse_error_envelope(400, {"error": "unsupported_grant_type", "error_description": "Only client_credentials."})
    assert only.code == "unsupported_grant_type" and only.message == "Only client_credentials."


@pytest.mark.asyncio
async def test_authenticate_raises_authentication_error_with_oauth_code(monkeypatch):
    oauth = {"error": "invalid_client", "error_description": "Invalid client credentials.",
             "message": "Invalid client credentials.", "code": "invalid_client"}
    real = httpx.AsyncClient

    def factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(lambda request: httpx.Response(401, json=oauth))
        return real(*args, **kwargs)

    monkeypatch.setattr("erghi.client.httpx.AsyncClient", factory)
    client = ErghiClient(api_url="http://x.test", client_id="a", client_secret="b")
    with pytest.raises(AuthenticationError) as info:
        await client.authenticate()
    assert info.value.error_code == "invalid_client"
    assert "Invalid client credentials." in str(info.value)


def test_error_code_constants_match_spec():
    assert set(SPEC["codes"].values()) == set(error_codes.ALL)
    assert len(error_codes.ALL) == len(SPEC["codes"])


def test_status_defaults_match_spec_and_exist():
    assert {str(k): v for k, v in STATUS_DEFAULT_CODES.items()} == SPEC["statusDefaults"]
    assert set(STATUS_DEFAULT_CODES.values()) <= error_codes.ALL
