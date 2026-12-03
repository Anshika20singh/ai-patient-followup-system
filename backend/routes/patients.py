from fastapi import APIRouter, Depends, HTTPException

from middleware.auth import verified_staff_user
from schemas.patient import PatientCreate, PatientUpdate

router = APIRouter(prefix="/patients", tags=["patients"])


@router.get("")
def list_patients(user: dict = Depends(verified_staff_user), service=Depends(lambda: __import__("main").get_service())):
    return service.list_patients(user["uid"])


@router.post("", status_code=201)
def create_patient(payload: PatientCreate, user: dict = Depends(verified_staff_user),
                  service=Depends(lambda: __import__("main").get_service())):
    return service.create_patient(user["uid"], payload.model_dump(exclude_unset=True))


@router.get("/{patient_id}")
def get_patient(patient_id: str, user: dict = Depends(verified_staff_user),
                service=Depends(lambda: __import__("main").get_service())):
    data = service.get_patient(user["uid"], patient_id)
    if not data:
        raise HTTPException(404, "Patient not found")
    return data


@router.patch("/{patient_id}")
def update_patient(patient_id: str, payload: PatientUpdate, user: dict = Depends(verified_staff_user),
                   service=Depends(lambda: __import__("main").get_service())):
    data = service.update_patient(user["uid"], patient_id,
                                  payload.model_dump(exclude_unset=True))
    if not data:
        raise HTTPException(404, "Patient not found")
    return data


@router.delete("/{patient_id}", status_code=204)
def delete_patient(patient_id: str, user: dict = Depends(verified_staff_user),
                   service=Depends(lambda: __import__("main").get_service())):
    if not service.delete_patient(user["uid"], patient_id):
        raise HTTPException(404, "Patient not found")
