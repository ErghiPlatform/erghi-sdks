"""
Erghi Python SDK — HMAC utilities (server-side)

Stateless module-level helpers for generating visitor identity hashes and
verifying webhook signatures. They do not require an ``ErghiClient``
instance. Keep your widgetSecretKey / webhook secret on the server —
never expose it to clients.
"""

from __future__ import annotations

import base64
import hashlib
import hmac as hmac_lib
import json
import time
import warnings
from collections.abc import Mapping
from typing import Any

from .webhooks import is_valid_webhook


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def create_identity_token(
    subject: str,
    secret: str,
    *,
    expires_in_seconds: int = 3600,
    claims: Mapping[str, Any] | None = None,
    now: float | None = None,
) -> str:
    """Sign the JWT identity token the widget and ``create_conversation`` accept.

    HS256 with claims ``sub``, ``iat`` and ``exp``. The key is the widget identity secret from
    the Erghi dashboard used as the WHOLE string, exactly as shown, including ``whsec_`` (it is
    not base64-decoded). The server rejects a token that expires more than 24 hours ahead. Extra
    ``claims`` become ``identity.<name>`` in integration bindings. Server-side only.
    """
    if not subject or not secret:
        raise ValueError("subject and secret are required")
    if not 0 < expires_in_seconds <= 86400:
        raise ValueError("expires_in_seconds must be between 1 and 86400")
    issued = int(time.time() if now is None else now)
    payload = {
        **dict(claims or {}),
        "sub": subject,
        "iat": issued,
        "exp": issued + expires_in_seconds,
    }
    signing_input = (
        _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
        + "."
        + _b64url(json.dumps(payload, separators=(",", ":")).encode())
    )
    sig = hmac_lib.new(secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256)
    return signing_input + "." + _b64url(sig.digest())


def _hex_hmac(message: str, secret_key: str) -> str:
    return hmac_lib.new(
        key=secret_key.encode("utf-8"),
        msg=message.encode("utf-8"),
        digestmod=hashlib.sha256,
    ).hexdigest()


def generate_identity_hash(visitor_id: str, secret_key: str) -> str:
    """
    Deprecated: superseded by signed identity tokens (``create_identity_token``); the hash
    still works for GUID visitor ids.

    Generate an HMAC-SHA256 hex digest for a visitor ID.

    Call this server-side to securely link your logged-in user to the Erghi widget.

    Args:
        visitor_id: Your system's user/visitor identifier.
        secret_key: The ``whsec_...`` secret from the Erghi Admin Portal.

    Returns:
        Lowercase hex-encoded HMAC-SHA256 digest (64 characters).

    Raises:
        ValueError: If ``visitor_id`` or ``secret_key`` is empty.

    Example::

        from erghi import generate_identity_hash

        identity_hash = generate_identity_hash(
            visitor_id=str(request.user.id),
            secret_key=settings.ERGHI_WIDGET_SECRET,
        )
    """
    warnings.warn(
        "generate_identity_hash is deprecated; use create_identity_token",
        DeprecationWarning,
        stacklevel=2,
    )
    if not visitor_id or not secret_key:
        raise ValueError("visitor_id and secret_key are required")
    return _hex_hmac(visitor_id, secret_key)


def verify_webhook_signature(
    payload: str | bytes,
    headers_or_signature: Mapping[str, str] | str,
    secret: str,
) -> bool:
    """
    Verify an incoming Erghi webhook delivery. Returns ``True`` or ``False``.

    Erghi signs deliveries the Standard Webhooks way: headers ``webhook-id``,
    ``webhook-timestamp`` and ``webhook-signature`` (``v1,`` + base64 HMAC-SHA256 of
    ``{id}.{timestamp}.{body}``, keyed with the base64 bytes after ``whsec_``). Pass the request
    headers and the RAW body::

        verify_webhook_signature(request.body, request.headers, settings.ERGHI_WEBHOOK_SECRET)

    ``verify_webhook`` raises a typed reason instead. Passing a signature string (the old
    ``X-Erghi-Signature`` form, HMAC of the body alone) still runs the old check but is
    deprecated: the server never sends that header, so it cannot verify a real delivery.
    """
    if not payload or not headers_or_signature or not secret:
        return False
    if not isinstance(headers_or_signature, str):
        try:
            return is_valid_webhook(secret, headers_or_signature, payload)
        except ValueError:
            return False
    warnings.warn(
        "verify_webhook_signature with a signature string is deprecated; pass the request headers",
        DeprecationWarning,
        stacklevel=2,
    )
    try:
        text = payload.decode("utf-8") if isinstance(payload, bytes) else payload
        expected = _hex_hmac(text, secret)
        return hmac_lib.compare_digest(expected.lower(), headers_or_signature.lower())
    except (TypeError, ValueError):
        return False
