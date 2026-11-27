from fastapi import APIRouter, Request

from app.schemas.health import HealthResponse

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
def health(request: Request) -> HealthResponse:
    """Process readiness only; no provider or external-service probes."""
    return HealthResponse(status="ok", mode=request.app.state.settings.app_mode)
