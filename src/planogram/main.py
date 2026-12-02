"""App factory. Lifespan owns the engine and migrations."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlmodel import SQLModel, create_engine

from .api import errors
from .api.routes import router
from .config import settings

engine = create_engine(
    settings().db,
    connect_args={"check_same_thread": False} if settings().db.startswith("sqlite") else {},
)


def apply_migrations() -> None:
    sql = Path("migrations/001_init.sql").read_text()
    with engine.begin() as conn:
        for statement in filter(None, (s.strip() for s in sql.split(";"))):
            conn.execute(text(statement))


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    SQLModel.metadata.create_all(engine)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Planogram",
        version="0.5.0",
        description="2D elevation planograms. Depth derives unit counts, never rendered.",
        lifespan=lifespan,
    )
    errors.install(app)
    app.include_router(router)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    web = Path("web")
    if web.is_dir():
        app.mount("/static", StaticFiles(directory=str(web)), name="static")

        @app.get("/")
        def index() -> FileResponse:
            return FileResponse(web / "index.html")

    return app


app = create_app()
