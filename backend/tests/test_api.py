from unittest.mock import patch

from fastapi.testclient import TestClient

import main
from middleware.auth import verified_user


class FakeService:
    def __init__(self):
        self.patient = {
            "id": "PAT-TEST",
            "ownerId": "test-user",
            "name": "Test Patient",
            "age": 40,
            "gender": "Other",
            "phone": "555-0100",
            "email": "",
            "address": "",
            "medicalCondition": "Demo",
            "dischargeDate": "2026-11-01",
            "attendingPhysician": "Demo Physician",
            "ward": "",
            "status": "Active",
            "emergencyContactName": "",
            "emergencyContactPhone": "",
            "careSummary": "Fictional test record",
        }

    def list_patients(self, uid): return [self.patient]
    def get_patient(self, uid, patient_id): return self.patient if patient_id == "PAT-TEST" else {}
    def create_patient(self, uid, payload): return {"id": "PAT-NEW", "ownerId": uid, **payload}
    def update_patient(self, uid, patient_id, payload): return {**self.patient, **payload}
    def delete_patient(self, uid, patient_id): return True
    def list_medicines(self, uid): return []
    def list_appointments(self, uid): return []
    def list_followups(self, uid): return []
    def create_medicine(self, uid, payload): return {"id": "MED-1", "ownerId": uid, "logs": [], **payload}
    def update_medicine(self, uid, item_id, payload): return {}
    def delete_medicine(self, uid, item_id): return True
    def update_dose_status(self, uid, item_id, log_id, status): return {}
    def create_appointment(self, uid, payload): return {"id": "APT-1", "ownerId": uid, **payload}
    def create_followup(self, uid, payload): return {"id": "FU-1", "ownerId": uid, "status": "Pending", **payload}
    def update_followup(self, uid, item_id, payload): return {}


fake = FakeService()
main.service = fake

app = main.app
app.dependency_overrides[verified_user] = lambda: {
    "uid": "test-user",
    "email": "staff@example.org",
    "name": "Test Staff",
}
client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_list_patients():
    response = client.get("/api/patients", headers={"Authorization": "Bearer test"})
    assert response.status_code == 200
    assert response.json()[0]["id"] == "PAT-TEST"


def test_patient_validation_rejects_invalid_age():
    response = client.post("/api/patients", json={
        "name": "Test",
        "age": 121,
        "gender": "Other",
        "phone": "555",
        "medicalCondition": "Demo",
        "dischargeDate": "2026-11-01",
        "attendingPhysician": "Demo",
    })
    assert response.status_code == 422


def test_cross_tenant_ai_patient_access():
    response = client.post("/api/ai/assist", json={
        "patientId": "PAT-MISSING",
        "question": "What should I track?",
    })
    assert response.status_code == 404
