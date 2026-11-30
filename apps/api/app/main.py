import asyncio
import time
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.health import router as health_router
from app.api.teaching import router as teaching_router
from app.api.voice import router as voice_router
from app.config import Settings
from app.providers.sarvam import SarvamTranscriber
from app.services.teaching import SessionError, TeachingService
from app.services.tts import TTSService


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings if settings is not None else Settings()
    service = TeachingService(settings)
    transcriber = SarvamTranscriber(settings)
    tts = TTSService(settings)

    @asynccontextmanager
    async def lifespan(app):
        async def cleanup():
            while True:
                await asyncio.sleep(30)
                service.cleanup()
                tts.cleanup()

        task = asyncio.create_task(cleanup())
        yield
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
        await service.close()
        await transcriber.close()
        await tts.close()

    app = FastAPI(title="ChalkTalk AI", version="0.0.0", lifespan=lifespan, max_body_size=262144)
    app.state.settings = settings
    app.state.teaching = service
    app.state.transcriber = transcriber
    app.state.tts = tts

    @app.exception_handler(SessionError)
    async def session_error(request: Request, error: SessionError):
        return JSONResponse(
            status_code=error.status,
            content={
                "error": {
                    "code": error.code,
                    "message": error.message,
                    "retryable": error.status == 429,
                }
            },
            headers={"Retry-After": "2"} if error.status == 429 else None,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, error: RequestValidationError):
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "invalid_request",
                    "message": "Check request fields, sizes and protocol version.",
                    "retryable": False,
                }
            },
        )

    @app.middleware("http")
    async def session_cache_policy(request: Request, call_next):
        started = time.perf_counter()
        response = await call_next(request)
        if request.url.path.startswith(("/api/v1/sessions", "/api/voice")):
            response.headers["Cache-Control"] = "no-store"
        stage = {"/api/voice/transcribe": "stt", "/api/voice/synthesize": "tts"}.get(
            request.url.path
        )
        if stage:
            response.headers["Server-Timing"] = (
                f"{stage};dur={(time.perf_counter() - started) * 1000:.3f}"
            )
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH"],
        allow_headers=["Content-Type"],
        expose_headers=["Server-Timing"],
    )
    app.include_router(health_router, prefix="/api/v1")
    app.include_router(teaching_router, prefix="/api/v1")
    app.include_router(voice_router, prefix="/api/voice")
    return app


app = create_app()
