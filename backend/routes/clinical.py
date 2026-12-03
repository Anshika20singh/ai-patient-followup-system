from fastapi import APIRouter, Depends, HTTPException

from middleware.auth import verified_staff_user
from schemas.clinical import (
    AppointmentCreate, DoseStatusUpdate, FollowupCreate, FollowupUpdate,
    MedicineCreate, MedicineUpdate,
)

router = APIRouter(tags=["clinical"])


def service_dep():
    import main
    return main.get_service()


@router.get("/medicines")
def list_medicines(user: dict = Depends(verified_staff_user), service=Depends(service_dep)):
    return service.list_medicines(user["uid"])


@router.post("/medicines", status_code=201)
def create_medicine(payload: MedicineCreate, user: dict = Depends(verified_staff_user),
                    service=Depends(service_dep)):
    try:
        return service.create_medicine(user["uid"], payload.model_dump(exclude_unset=True))
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@router.patch("/medicines/{medicine_id}")
def update_medicine(medicine_id: str, payload: MedicineUpdate, user: dict = Depends(verified_staff_user),
                    service=Depends(service_dep)):
    data = service.update_medicine(user["uid"], medicine_id,
                                   payload.model_dump(exclude_unset=True))
    if not data:
        raise HTTPException(404, "Medicine not found")
    return data


@router.delete("/medicines/{medicine_id}", status_code=204)
def delete_medicine(medicine_id: str, user: dict = Depends(verified_staff_user),
                    service=Depends(service_dep)):
    if not service.delete_medicine(user["uid"], medicine_id):
        raise HTTPException(404, "Medicine not found")


@router.patch("/medicines/{medicine_id}/dose")
def update_dose(medicine_id: str, payload: DoseStatusUpdate, user: dict = Depends(verified_staff_user),
                service=Depends(service_dep)):
    data = service.update_dose_status(user["uid"], medicine_id, payload.logId, payload.status)
    if not data:
        raise HTTPException(404, "Medicine or dose log not found")
    return data


@router.get("/appointments")
def list_appointments(user: dict = Depends(verified_staff_user), service=Depends(service_dep)):
    return service.list_appointments(user["uid"])


@router.post("/appointments", status_code=201)
def create_appointment(payload: AppointmentCreate, user: dict = Depends(verified_staff_user),
                       service=Depends(service_dep)):
    try:
        return service.create_appointment(user["uid"], payload.model_dump(exclude_unset=True))
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@router.get("/followups")
def list_followups(user: dict = Depends(verified_staff_user), service=Depends(service_dep)):
    return service.list_followups(user["uid"])


@router.post("/followups", status_code=201)
def create_followup(payload: FollowupCreate, user: dict = Depends(verified_staff_user),
                    service=Depends(service_dep)):
    try:
        return service.create_followup(user["uid"], payload.model_dump(exclude_unset=True))
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@router.patch("/followups/{followup_id}")
def update_followup(followup_id: str, payload: FollowupUpdate, user: dict = Depends(verified_staff_user),
                    service=Depends(service_dep)):
    data = service.update_followup(user["uid"], followup_id,
                                   payload.model_dump(exclude_unset=True))
    if not data:
        raise HTTPException(404, "Follow-up not found")
    return data
