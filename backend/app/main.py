import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.api.routes import router
from app.core.config import get_settings
from app.core.security import SecurityMiddleware
from app.database.seed import seed_demo_data
from app.database.session import Base, SessionLocal, engine, migrate_add_columns

settings = get_settings()
logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("vaanialert")


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    if added := migrate_add_columns():
        log.info("Database migrated: added %s", ", ".join(added))
    if settings.seed_demo_data:
        with SessionLocal() as db:
            seed_demo_data(db)
    log.info("VaaniAlert API ready (AI=%s, STT=%s, TTS=%s)",
             "anthropic" if settings.llm_enabled else "rules",
             "whisper" if settings.stt_enabled else "browser/manual",
             settings.resolved_tts_provider + " + browser")
    yield


app = FastAPI(title="VaaniAlert API", version="1.0.0", description="Voice-first hyperlocal hazard companion", lifespan=lifespan)
app.add_middleware(SecurityMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Client-Id", "X-Admin-Token"],
)
app.include_router(router)


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server. Please try again."})


# Serve the built frontend (single-port / Docker mode) when it exists.
dist = Path(settings.frontend_dist).resolve()
if dist.is_dir():
    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        target = (dist / path).resolve()
        if path and target.is_file() and dist in target.parents:
            return FileResponse(target)
        return FileResponse(dist / "index.html")
