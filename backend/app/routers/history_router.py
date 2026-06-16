from fastapi import APIRouter
from app.models.schemas import ReplayQuery
from app.services.history_service import get_replay_data, get_history_range

router = APIRouter()

@router.post("/replay/query")
def query_replay(query: ReplayQuery):
    return get_replay_data(query.start_time, query.end_time, query.device_ids)

@router.get("/replay/range")
def history_range():
    return get_history_range()
