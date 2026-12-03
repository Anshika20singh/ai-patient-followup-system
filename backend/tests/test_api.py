from unittest.mock import patch

from fastapi.testclient import TestClient

import main
from middleware.auth import verified_patient_user, verified_user
from services.firestore_service import FirestoreService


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
    def link_patient_account(self, uid, email, name, phone):
        return {"patientId": "PAT-TEST", "name": self.patient["name"], "email": email, "phone": phone}
    def get_patient_portal(self, uid):
        if uid != "patient-user":
            return {}
        return {
            "patient": {"id": "PAT-TEST", "name": self.patient["name"]},
            "medicines": [],
            "appointments": [],
            "followups": [],
            "messages": [],
        }
    def update_linked_patient_profile(self, uid, payload): return {}
    def update_patient_dose(self, uid, medicine_id, log_id, log_date, log_time, status): return {}
    def complete_patient_appointment(self, uid, appointment_id, today): return {}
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
    "provider": "google.com",
}
client = TestClient(app)

class FakeSnapshot:
    def __init__(self, doc_id, data):
        self.id = doc_id
        self._data = data
        self.exists = True

    def to_dict(self):
        return self._data


class FakeDocumentReference:
    def __init__(self, doc_id, data, database):
        self.id = doc_id
        self.data = data
        self.database = database

    def get(self, transaction=None):
        return FakeSnapshot(self.id, self.data)

    def update(self, payload):
        self.database.update_calls.append((self.id, payload))


class FakeCollection:
    def __init__(self, database):
        self.database = database

    def document(self, doc_id):
        return FakeDocumentReference(doc_id, self.database.documents[doc_id], self.database)


class FakeDatabase:
    def __init__(self, documents):
        self.documents = documents
        self.update_calls = []

    def collection(self, name):
        return FakeCollection(self)

    def transaction(self):
        return object()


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


def test_patient_account_link_uses_verified_identity():
    original = app.dependency_overrides.get(verified_patient_user)
    app.dependency_overrides[verified_patient_user] = lambda: {
        "uid": "patient-user",
        "email": "patient@example.org",
        "provider": "password",
    }
    try:
        response = client.post("/api/patient-auth/link", json={
            "name": "Test Patient",
            "phone": "555-0100",
        })
    finally:
        if original is None:
            app.dependency_overrides.pop(verified_patient_user, None)
        else:
            app.dependency_overrides[verified_patient_user] = original
    assert response.status_code == 201
    assert response.json()["patientId"] == "PAT-TEST"


def test_patient_portal_does_not_return_unlinked_records():
    original = app.dependency_overrides.get(verified_patient_user)
    app.dependency_overrides[verified_patient_user] = lambda: {
        "uid": "unlinked-user",
        "email": "unlinked@example.org",
        "provider": "password",
    }
    try:
        response = client.get("/api/patient/me")
    finally:
        if original is None:
            app.dependency_overrides.pop(verified_patient_user, None)
        else:
            app.dependency_overrides[verified_patient_user] = original
    assert response.status_code == 404


def test_staff_api_rejects_patient_auth_provider():
    original = app.dependency_overrides[verified_user]
    app.dependency_overrides[verified_user] = lambda: {
        "uid": "patient-user",
        "email": "patient@example.org",
        "name": "Test Patient",
        "provider": "password",
    }
    try:
        response = client.get("/api/patients")
    finally:
        app.dependency_overrides[verified_user] = original
    assert response.status_code == 403


def test_patient_dose_update_cannot_touch_another_patients_medicine():
    database = FakeDatabase({
        "MED-OWNED": {
            "id": "MED-OWNED",
            "patientUserId": "patient-A",
            "startDate": "2026-01-01",
            "endDate": "2026-12-31",
            "reminderTimings": ["08:00"],
            "logs": [],
        },
    })
    service = FirestoreService(database)
    with patch("services.firestore_service.firestore.transactional", lambda function: function):
        result = service.update_patient_dose(
            "patient-B", "MED-OWNED", "LOG-1", "2026-12-03", "08:00", "Taken"
        )
    assert result == {}
    assert database.update_calls == []
