from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import firebase_admin
from firebase_admin import credentials, firestore


def initialize_firebase(settings):
    if not firebase_admin._apps:
        service_account = settings.service_account_dict
        if service_account:
            cred = credentials.Certificate(service_account)
        else:
            cred = credentials.ApplicationDefault()
        options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
        firebase_admin.initialize_app(cred, options)
    try:
        return firestore.client(database_id=settings.firebase_database_id)
    except TypeError:
        return firestore.client()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_id(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:10].upper()}"


def clean_payload(payload: dict[str, Any]) -> dict[str, Any]:
    return {key: (value.isoformat() if hasattr(value, "isoformat") else value)
            for key, value in payload.items()}


class FirestoreService:
    def __init__(self, db):
        self.db = db

    def _owned_doc(self, collection: str, doc_id: str, uid: str) -> dict:
        doc = self.db.collection(collection).document(doc_id).get()
        if not doc.exists:
            return {}
        data = doc.to_dict() or {}
        if data.get("ownerId") != uid:
            return {}
        data["id"] = doc.id
        return data

    def list_owned(self, collection: str, uid: str) -> list[dict]:
        docs = self.db.collection(collection).where("ownerId", "==", uid).stream()
        result = []
        for doc in docs:
            data = doc.to_dict() or {}
            data["id"] = doc.id
            result.append(data)
        return result

    def get_patient(self, uid: str, patient_id: str) -> dict:
        return self._owned_doc("patients", patient_id, uid)

    def list_patients(self, uid: str) -> list[dict]:
        return self.list_owned("patients", uid)

    def create_patient(self, uid: str, payload: dict) -> dict:
        patient_id = generate_id("PAT")
        now = iso_now()
        data = {"id": patient_id, "ownerId": uid, **clean_payload(payload),
                "createdAt": now, "updatedAt": now}
        self.db.collection("patients").document(patient_id).set(data)
        return data

    def update_patient(self, uid: str, patient_id: str, payload: dict) -> dict:
        existing = self.get_patient(uid, patient_id)
        if not existing:
            return {}
        updates = clean_payload(payload)
        updates["updatedAt"] = iso_now()
        self.db.collection("patients").document(patient_id).update(updates)
        existing.update(updates)
        return existing

    def delete_patient(self, uid: str, patient_id: str) -> bool:
        if not self.get_patient(uid, patient_id):
            return False
        self.db.collection("patients").document(patient_id).delete()
        return True

    def create_medicine(self, uid: str, payload: dict) -> dict:
        if not self.get_patient(uid, payload["patientId"]):
            raise ValueError("Patient not found or access denied")
        item_id = generate_id("MED")
        now = iso_now()
        data = {"id": item_id, "ownerId": uid, "logs": [], **clean_payload(payload),
                "createdAt": now, "updatedAt": now}
        self.db.collection("medicines").document(item_id).set(data)
        return data

    def list_medicines(self, uid: str) -> list[dict]:
        return self.list_owned("medicines", uid)

    def get_medicine(self, uid: str, item_id: str) -> dict:
        return self._owned_doc("medicines", item_id, uid)

    def update_medicine(self, uid: str, item_id: str, payload: dict) -> dict:
        existing = self.get_medicine(uid, item_id)
        if not existing:
            return {}
        updates = clean_payload(payload)
        updates["updatedAt"] = iso_now()
        self.db.collection("medicines").document(item_id).update(updates)
        existing.update(updates)
        return existing

    def delete_medicine(self, uid: str, item_id: str) -> bool:
        if not self.get_medicine(uid, item_id):
            return False
        self.db.collection("medicines").document(item_id).delete()
        return True

    def update_dose_status(self, uid: str, item_id: str, log_id: str, status: str) -> dict:
        medicine = self.get_medicine(uid, item_id)
        if not medicine:
            return {}
        found = False
        logs = medicine.get("logs", [])
        for log in logs:
            if log.get("id") == log_id:
                log["status"] = status
                log["recordedAt"] = iso_now()
                found = True
                break
        if not found:
            return {}
        self.db.collection("medicines").document(item_id).update({
            "logs": logs, "updatedAt": iso_now()
        })
        medicine["logs"] = logs
        return medicine

    def create_appointment(self, uid: str, payload: dict) -> dict:
        if not self.get_patient(uid, payload["patientId"]):
            raise ValueError("Patient not found or access denied")
        item_id = generate_id("APT")
        now = iso_now()
        data = {"id": item_id, "ownerId": uid, **clean_payload(payload),
                "createdAt": now, "updatedAt": now}
        self.db.collection("appointments").document(item_id).set(data)
        return data

    def list_appointments(self, uid: str) -> list[dict]:
        return self.list_owned("appointments", uid)

    def create_followup(self, uid: str, payload: dict) -> dict:
        if not self.get_patient(uid, payload["patientId"]):
            raise ValueError("Patient not found or access denied")
        item_id = generate_id("FU")
        now = iso_now()
        data = {"id": item_id, "ownerId": uid, "status": "Pending",
                **clean_payload(payload), "createdAt": now, "updatedAt": now}
        self.db.collection("followups").document(item_id).set(data)
        return data

    def list_followups(self, uid: str) -> list[dict]:
        return self.list_owned("followups", uid)

    def update_followup(self, uid: str, item_id: str, payload: dict) -> dict:
        existing = self._owned_doc("followups", item_id, uid)
        if not existing:
            return {}
        updates = clean_payload(payload)
        updates["updatedAt"] = iso_now()
        self.db.collection("followups").document(item_id).update(updates)
        existing.update(updates)
        return existing
