"""Custom exceptions for Erghi SDK"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any


class ErghiError(Exception):
    """Base exception for Erghi SDK.

    ``code`` is the SDK's own category (``AUTH_ERROR``, ``NOT_FOUND``, ``API_ERROR``, ...). When the error came
    from an HTTP response, ``error_code`` is the platform's machine code (``file_too_large``, ``plan_required``,
    or the status default such as ``unauthorized``); compare it with the constants in ``erghi.error_codes``.
    ``message`` is text safe to show to a user, ``status`` (alias ``status_code``) is the HTTP status, ``errors``
    holds per-field messages of a ``validation_failed`` response and ``extras`` the other top-level fields of the
    body (``limit``, ``maxBytes``, ``requiredScope``, ``correlationId``, ...).
    """

    def __init__(
        self,
        message: str,
        code: str,
        status_code: int | None = None,
        details: Any | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details
        self.error_code: str | None = None
        self.errors: dict[str, list[str]] | None = None
        self.extras: dict[str, Any] = {}

    @property
    def status(self) -> int | None:
        """Alias of ``status_code``."""
        return self.status_code

    def apply_envelope(self, envelope: ErrorEnvelope) -> None:
        """Copies a parsed error body onto this error (``error_code``, ``errors``, ``extras``)."""
        self.error_code = envelope.code
        self.errors = envelope.errors
        self.extras = dict(envelope.extras)


# The code an error with no (or an unreadable) body gets, by HTTP status.
STATUS_DEFAULT_CODES: dict[int, str] = {
    400: "bad_request",
    401: "unauthorized",
    402: "payment_required",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    413: "payload_too_large",
    415: "unsupported_media_type",
    422: "unprocessable_entity",
    429: "rate_limited",
    500: "internal_error",
    502: "bad_gateway",
    503: "service_unavailable",
}

_MACHINE_LOWER = re.compile(r"^[a-z][a-z0-9_]*$")
_MACHINE_UPPER = re.compile(r"^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$")
_KNOWN_KEYS = {"error", "message", "code", "errors", "error_description", "retryAfter"}


@dataclass
class ErrorEnvelope:
    """A parsed error response. See :func:`parse_error_envelope`."""

    code: str
    message: str
    errors: dict[str, list[str]] | None = None
    retry_after: int | None = None
    extras: dict[str, Any] = field(default_factory=dict)


def default_code_for_status(status: int) -> str:
    """The code for a status with no body: the table above, else ``bad_request`` (4xx) or ``internal_error``."""
    return STATUS_DEFAULT_CODES.get(status, "internal_error" if status >= 500 else "bad_request")


def _text(value: Any) -> str | None:
    return value if isinstance(value, str) and value.strip() else None


def parse_error_envelope(
    status: int, body: Any = None, headers: Mapping[str, str] | None = None
) -> ErrorEnvelope:
    """Reads an error response of any known shape; never raises.

    The platform's envelope is ``{error, message, code, errors?, ...camelCase extras}``. This also reads the shapes
    production served before it: ``{error: "<code>", message}``, ``{error: "<sentence>"}``, ProblemDetails
    (``title`` / ``detail``), GoTrue (``msg`` / ``error_description``), an upper-case billing code and an empty
    body. The OAuth token endpoint keeps RFC 6749: ``error`` is the OAuth code and ``error_description`` its text;
    ``code`` carries the same value.

    ``body`` may be parsed JSON, a JSON string, bytes or ``None``.
    """
    data: dict[str, Any] | None = None
    if isinstance(body, (bytes, bytearray)):
        body = bytes(body).decode("utf-8", errors="replace")
    if isinstance(body, str):
        try:
            body = json.loads(body)
        except ValueError:
            body = None
    if isinstance(body, dict):
        data = body

    d = data or {}
    body_message = _text(d.get("message"))
    body_error = _text(d.get("error"))
    description = _text(d.get("error_description"))

    code = _text(d.get("code"))
    if (
        code is None
        and body_error
        and (_MACHINE_LOWER.match(body_error) or _MACHINE_UPPER.match(body_error))
    ):
        code = body_error
    code = code.lower() if code else None
    if code is None or not _MACHINE_LOWER.match(code):
        code = default_code_for_status(status)

    message = (
        description
        or body_message
        or body_error
        or _text(d.get("detail"))
        or _text(d.get("title"))
        or _text(d.get("msg"))
        or f"HTTP {status}"
    )

    errors: dict[str, list[str]] | None = None
    raw_errors = d.get("errors")
    if isinstance(raw_errors, dict):
        parsed: dict[str, list[str]] = {}
        for name, messages in raw_errors.items():
            if isinstance(messages, list):
                parsed[str(name)] = [m for m in messages if isinstance(m, str)]
            elif isinstance(messages, str):
                parsed[str(name)] = [messages]
        errors = parsed or None

    extras: dict[str, Any] = {}
    for key, value in d.items():
        if key in _KNOWN_KEYS:
            continue
        # Reply-engine errors used ``human_name`` before the envelope; they say ``humanName`` now.
        extras["humanName" if key == "human_name" and "humanName" not in d else key] = value

    retry_after: int | None = None
    raw_retry = d.get("retryAfter")
    if isinstance(raw_retry, (int, float)) and not isinstance(raw_retry, bool):
        retry_after = int(raw_retry)
    elif headers is not None:
        header = next((v for k, v in headers.items() if k.lower() == "retry-after"), None)
        try:
            retry_after = int(str(header)) if header is not None else None
        except ValueError:
            retry_after = None

    return ErrorEnvelope(
        code=code, message=message, errors=errors, retry_after=retry_after, extras=extras
    )


class AuthenticationError(ErghiError):
    """Authentication failed"""

    def __init__(self, message: str = "Authentication failed", details: Any | None = None) -> None:
        super().__init__(message, "AUTH_ERROR", 401, details)


class ValidationError(ErghiError):
    """Validation failed"""

    def __init__(
        self,
        message: str = "Validation failed",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message, "VALIDATION_ERROR", 400, details)


class RateLimitError(ErghiError):
    """Rate limit exceeded"""

    def __init__(self, message: str = "Rate limit exceeded", retry_after: int = 60) -> None:
        super().__init__(message, "RATE_LIMIT_ERROR", 429)
        self.retry_after = retry_after


class NetworkError(ErghiError):
    """Network request failed"""

    def __init__(self, message: str = "Network request failed", details: Any | None = None) -> None:
        super().__init__(message, "NETWORK_ERROR", None, details)


class NotFoundError(ErghiError):
    """Resource not found"""

    def __init__(self, message: str = "Resource not found") -> None:
        super().__init__(message, "NOT_FOUND", 404)


class HubException(ErghiError):
    """The real-time hub rejected an invocation (a SignalR Completion message with an
    error) -- for example ConversationOwnershipHubFilter denying JoinConversation/
    SendMessage/etc. for a conversation outside the caller's own workspace."""

    def __init__(self, message: str) -> None:
        super().__init__(message, "HUB_EXCEPTION")


class ApiError(ErghiError):
    """The platform refused a call with a machine-readable code, for example 409 ``turn_closed``,
    ``turn_superseded``, ``human_engaged``, ``handoff_unavailable`` or 403 ``configure_ai_required``.

    ``code`` stays ``"API_ERROR"`` (as before); the platform's code is ``error_code`` and the close
    reason, when it gives one, is ``reason``.
    """

    def __init__(
        self,
        message: str,
        status_code: int | None = None,
        details: Any | None = None,
        error_code: str | None = None,
        reason: str | None = None,
    ) -> None:
        super().__init__(message, "API_ERROR", status_code, details)
        self.error_code = error_code
        self.reason = reason
