from fastapi import APIRouter, Query, Request

from app.schemas.teaching import (
    ChangePreferences,
    CreateSession,
    Delivery,
    Interrupt,
    LessonUpdate,
    Prefetch,
    Question,
    Resume,
    SessionView,
    TurnView,
)

router = APIRouter()


@router.post(
    "/sessions", status_code=201, response_model=SessionView, response_model_exclude_unset=True
)
async def create_session(body: CreateSession, request: Request):
    return await request.app.state.teaching.create(body)


@router.get("/sessions/{sid}", response_model=SessionView, response_model_exclude_unset=True)
async def read_session(sid: str, request: Request):
    service = request.app.state.teaching
    session = service.get(sid)
    async with session.lock:
        return service.view(session)


@router.patch("/sessions/{sid}", response_model=SessionView, response_model_exclude_unset=True)
async def preferences(sid: str, body: ChangePreferences, request: Request):
    return await request.app.state.teaching.preferences(sid, body)


@router.post(
    "/sessions/{sid}/turns",
    status_code=202,
    response_model=TurnView,
    response_model_exclude_unset=True,
)
async def question(sid: str, body: Question, request: Request):
    return await request.app.state.teaching.question(sid, body)


@router.get(
    "/sessions/{sid}/turns/{tid}", response_model=TurnView, response_model_exclude_unset=True
)
async def read_turn(
    sid: str, tid: str, request: Request, afterSegmentIndex: int = Query(-1, ge=-1, le=7)
):
    service = request.app.state.teaching
    session = service.get(sid)
    async with session.lock:
        return service.turn_view(session, tid, afterSegmentIndex)


@router.post(
    "/sessions/{sid}/text-delivery", response_model=SessionView, response_model_exclude_unset=True
)
async def deliver(sid: str, body: Delivery, request: Request):
    return await request.app.state.teaching.deliver(sid, body)


@router.post(
    "/sessions/{sid}/lesson-turns",
    status_code=202,
    response_model=LessonUpdate,
    response_model_exclude_unset=True,
)
async def lesson_question(sid: str, body: Question, request: Request):
    return await request.app.state.teaching.question_bundle(sid, body)


@router.post(
    "/sessions/{sid}/lesson-delivery",
    response_model=LessonUpdate,
    response_model_exclude_unset=True,
)
async def lesson_deliver(sid: str, body: Delivery, request: Request):
    return await request.app.state.teaching.delivery_bundle(sid, body)


@router.post(
    "/sessions/{sid}/turns/{tid}/prefetch",
    response_model=TurnView,
    response_model_exclude_unset=True,
)
async def prefetch(sid: str, tid: str, body: Prefetch, request: Request):
    return await request.app.state.teaching.prefetch(sid, tid, body)


@router.post(
    "/sessions/{sid}/turns/{tid}/prefetch/cancel",
    response_model=TurnView,
    response_model_exclude_unset=True,
)
async def cancel_prefetch(sid: str, tid: str, body: Prefetch, request: Request):
    return await request.app.state.teaching.cancel_prefetch(sid, tid, body)


@router.post(
    "/sessions/{sid}/interrupt", response_model=SessionView, response_model_exclude_unset=True
)
async def interrupt(sid: str, body: Interrupt, request: Request):
    return await request.app.state.teaching.interrupt(sid, body)


@router.post(
    "/sessions/{sid}/resume", response_model=LessonUpdate, response_model_exclude_unset=True
)
async def resume(sid: str, body: Resume, request: Request):
    return await request.app.state.teaching.resume(sid, body)
