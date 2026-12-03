from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from middleware.auth import verified_patient_user
from schemas.patient import PatientAccountLink, PatientDoseStatusUpdate, PatientProfileUpdate

router = APIRouter(prefix="/patient", tags=["patient portal"])
auth_router = APIRouter(prefix="/patient-auth", tags=["patient authentication"])


def service_dep():
    import main
    return main.get_service()


@auth_router.post("/link", status_code=201)
def link_patient_account(
    payload: PatientAccountLink,
    user: dict = Depends(verified_patient_user),
    service=Depends(service_dep),
):
    try:
        return service.link_patient_account(
            user["uid"], user.get("email") or "", payload.name, payload.phone
        )
    except ValueError as exc:
        message = str(exc)
        status_code = 409 if "already linked" in message.lower() else 404
        raise HTTPException(status_code, message)


@router.get("/me")
def get_patient_portal(
    user: dict = Depends(verified_patient_user),
    service=Depends(service_dep),
):
    data = service.get_patient_portal(user["uid"])
    if not data:
        raise HTTPException(404, "No patient record is linked to this account")
    return data


@router.patch("/me")
def update_patient_profile(
    payload: PatientProfileUpdate,
    user: dict = Depends(verified_patient_user),
    service=Depends(service_dep),
):
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(422, "At least one profile field must be provided")
    data = service.update_linked_patient_profile(user["uid"], updates)
    if not data:
        raise HTTPException(404, "Patient record not found")
    return data


@router.patch("/medicines/{medicine_id}/dose")
def update_patient_dose(
    medicine_id: str,
    payload: PatientDoseStatusUpdate,
    user: dict = Depends(verified_patient_user),
    service=Depends(service_dep),
):
    if payload.time[:2] > "23" or payload.time[3:] > "59":
        raise HTTPException(422, "Time must be a valid 24-hour HH:mm value")
    try:
        data = service.update_patient_dose(
            user["uid"], medicine_id, payload.logId,
            payload.date.isoformat(), payload.time, payload.status
        )
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    if not data:
        raise HTTPException(404, "Medicine schedule not found")
    return data


@router.patch("/appointments/{appointment_id}/complete")
def complete_patient_appointment(
    appointment_id: str,
    today: date,
    user: dict = Depends(verified_patient_user),
    service=Depends(service_dep),
):
    try:
        data = service.complete_patient_appointment(user["uid"], appointment_id, today)
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    if not data:
        raise HTTPException(404, "Appointment not found")
    return data
