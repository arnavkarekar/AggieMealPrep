"""One error shape for the whole API.

Every failure the client can see comes back as::

    {"error": {"code": "invalid", "message": "...", "fields": {...}}}

so the Expo app has a single branch to write rather than one per status code.
``fields`` is present only for validation failures.
"""

import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)

CODE_BY_STATUS = {
    400: "invalid",
    401: "unauthenticated",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    415: "unsupported_media_type",
    429: "rate_limited",
}


def api_exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(detail=getattr(exc, "message_dict", None) or list(exc.messages))
    if isinstance(exc, IntegrityError):
        exc = APIException(detail="That record already exists.")
        exc.status_code = status.HTTP_409_CONFLICT

    response = drf_exception_handler(exc, context)
    if response is None:
        # Nothing DRF recognises: a bug. Log it with the traceback and hand the
        # client a shape it can parse rather than Django's HTML 500 page.
        logger.exception("Unhandled API error", exc_info=exc)
        return Response(
            {"error": {"code": "server_error", "message": "Something went wrong on our side."}},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    code = getattr(exc, "default_code", None) or CODE_BY_STATUS.get(response.status_code, "error")
    detail = response.data
    payload: dict = {"code": str(code)}

    if isinstance(detail, dict) and "detail" in detail and len(detail) == 1:
        payload["message"] = str(detail["detail"])
    elif isinstance(detail, dict):
        payload["code"] = "invalid"
        payload["message"] = "Some of those values need fixing."
        payload["fields"] = detail
    elif isinstance(detail, list):
        payload["message"] = "; ".join(str(item) for item in detail) or "Request rejected."
    else:
        payload["message"] = str(detail)

    response.data = {"error": payload}
    return response
