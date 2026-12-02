"""RFC 9457 rendering for the whole error hierarchy."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from ..errors import PlanogramError


def _problem(exc: PlanogramError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status,
        media_type="application/problem+json",
        content={
            "type": f"https://planogram.local/errors/{exc.code.lower()}",
            "title": exc.code.replace("_", " ").title(),
            "status": exc.status,
            "code": exc.code,
            "detail": exc.detail,
            **exc.ctx,
        },
    )


def install(app: FastAPI) -> None:
    @app.exception_handler(PlanogramError)
    async def _handle(_: Request, exc: PlanogramError) -> JSONResponse:
        return _problem(exc)
