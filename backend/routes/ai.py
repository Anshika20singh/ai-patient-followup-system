from fastapi import APIRouter, Depends, HTTPException

from middleware.auth import verified_staff_user
from schemas.ai import AssistanceRequest
from services.gemini_service import answer_assistance

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/assist")
async def assist(payload: AssistanceRequest, user: dict = Depends(verified_staff_user),
                 service=Depends(lambda: __import__("main").get_service()),
                 settings=Depends(lambda: __import__("main").get_settings())):
    patient = service.get_patient(user["uid"], payload.patientId)
    if not patient:
        raise HTTPException(404, "Patient not found")
    medicines = [m for m in service.list_medicines(user["uid"]) if m.get("patientId") == payload.patientId]
    appointments = [a for a in service.list_appointments(user["uid"]) if a.get("patientId") == payload.patientId]
    followups = [f for f in service.list_followups(user["uid"]) if f.get("patientId") == payload.patientId]
    try:
        answer = await answer_assistance(
            settings.gemini_api_key,
            settings.gemini_model,
            payload.question,
            {**patient, "medicines": medicines, "appointments": appointments, "followups": followups},
        )
    except RuntimeError as exc:
        raise HTTPException(503, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"AI assistance unavailable: {exc}")
    return {"answer": answer}
