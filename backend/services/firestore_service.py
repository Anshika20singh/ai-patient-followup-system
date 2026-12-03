from datetime import date, datetime, timedelta, timezone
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

    @staticmethod
    def _normalized_phone(value: str) -> str:
        return "".join(character for character in value if character.isdigit())

    def _linked_patient(self, uid: str) -> dict:
        matches = list(
            self.db.collection("patients")
            .where("patientUserId", "==", uid)
            .limit(2)
            .stream()
        )
        if not matches:
            return {}
        if len(matches) > 1:
            raise RuntimeError("Patient account is linked to multiple patient records")
        data = matches[0].to_dict() or {}
        data["id"] = matches[0].id
        return data

    def link_patient_account(self, uid: str, email: str, name: str, phone: str) -> dict:
        normalized_email = email.strip().casefold()
        normalized_phone = self._normalized_phone(phone)
        if not normalized_email or not normalized_phone:
            raise ValueError("A valid verified email and phone number are required")

        account_ref = self.db.collection("patientAccounts").document(uid)
        existing_account = account_ref.get()
        if existing_account.exists:
            account = existing_account.to_dict() or {}
            if str(account.get("email", "")).casefold() != normalized_email:
                raise ValueError("This account is already linked to a different patient")
            patient = self._linked_patient(uid)
            if patient:
                return {
                    "patientId": patient["id"],
                    "name": patient.get("name", name),
                    "email": patient.get("email", normalized_email),
                    "phone": patient.get("phone", phone),
                }

        candidates = []
        for document in self.db.collection("patients").stream():
            record = document.to_dict() or {}
            record_email = str(record.get("email", "")).strip().casefold()
            record_phone = self._normalized_phone(str(record.get("phone", "")))
            if record_email == normalized_email and record_phone == normalized_phone:
                record["id"] = document.id
                candidates.append(record)

        if not candidates:
            raise ValueError("No patient record matches this verified email and phone number")
        if len(candidates) != 1:
            raise ValueError("Multiple patient records match these details; contact clinic staff")

        patient = candidates[0]
        patient_ref = self.db.collection("patients").document(patient["id"])
        now = datetime.now(timezone.utc)

        @firestore.transactional
        def claim_patient(transaction):
            snapshot = patient_ref.get(transaction=transaction)
            current = snapshot.to_dict() or {}
            linked_uid = current.get("patientUserId")
            if linked_uid and linked_uid != uid:
                raise ValueError("This patient record is already linked to another account")
            transaction.update(patient_ref, {"patientUserId": uid, "updatedAt": now})

        claim_patient(self.db.transaction())

        for collection_name in ("medicines", "appointments", "followups"):
            documents = list(
                self.db.collection(collection_name)
                .where("patientId", "==", patient["id"])
                .stream()
            )
            for offset in range(0, len(documents), 400):
                batch = self.db.batch()
                for document in documents[offset:offset + 400]:
                    batch.update(document.reference, {
                        "patientUserId": uid,
                        "updatedAt": now,
                    })
                batch.commit()

        account_ref.set({
            "uid": uid,
            "patientId": patient["id"],
            "name": str(patient.get("name") or name).strip()[:120],
            "email": normalized_email,
            "phone": str(patient.get("phone") or phone).strip()[:40],
            "createdAt": now,
            "updatedAt": now,
        })
        return {
            "patientId": patient["id"],
            "name": patient.get("name", name),
            "email": patient.get("email", normalized_email),
            "phone": patient.get("phone", phone),
        }

    def get_patient_portal(self, uid: str) -> dict:
        patient = self._linked_patient(uid)
        if not patient:
            return {}
        patient_id = patient["id"]

        def list_patient_collection(collection_name: str) -> list[dict]:
            documents = (
                self.db.collection(collection_name)
                .where("patientUserId", "==", uid)
                .stream()
            )
            records = []
            for document in documents:
                record = document.to_dict() or {}
                record["id"] = document.id
                record.pop("ownerId", None)
                record.pop("patientUserId", None)
                records.append(record)
            return records

        safe_patient = {
            key: value
            for key, value in patient.items()
            if key not in {"ownerId", "patientUserId"}
        }
        medicines = list_patient_collection("medicines")
        appointments = list_patient_collection("appointments")
        followups = [
            {
                key: value
                for key, value in followup.items()
                if key not in {"staffNotes", "completedBy"}
            }
            for followup in list_patient_collection("followups")
        ]
        messages = list_patient_collection("patientMessages")
        messages = [
            message for message in messages
            if message.get("patientId") == patient_id
            and message.get("messageType") == "staff_message"
        ]
        return {
            "patient": safe_patient,
            "medicines": medicines,
            "appointments": appointments,
            "followups": followups,
            "messages": messages,
        }

    def update_linked_patient_profile(self, uid: str, updates: dict) -> dict:
        patient = self._linked_patient(uid)
        if not patient:
            return {}
        safe_updates = {
            key: str(value).strip()
            for key, value in updates.items()
            if key in {"name", "phone", "address"}
        }
        if not safe_updates:
            return patient
        safe_updates["updatedAt"] = datetime.now(timezone.utc)
        self.db.collection("patients").document(patient["id"]).update(safe_updates)
        patient.update(safe_updates)
        return {
            key: value
            for key, value in patient.items()
            if key not in {"ownerId", "patientUserId"}
        }

    def _patient_owned_doc(self, collection_name: str, document_id: str, uid: str) -> dict:
        snapshot = self.db.collection(collection_name).document(document_id).get()
        if not snapshot.exists:
            return {}
        data = snapshot.to_dict() or {}
        if data.get("patientUserId") != uid:
            return {}
        data["id"] = snapshot.id
        return data

    def update_patient_dose(
        self,
        uid: str,
        medicine_id: str,
        log_id: str,
        log_date: str,
        log_time: str,
        status: str,
    ) -> dict:
        requested_date = date.fromisoformat(log_date)
        if requested_date > date.today() + timedelta(days=1):
            raise ValueError("A future medicine reminder cannot be updated")
        medicine_ref = self.db.collection("medicines").document(medicine_id)
        now = datetime.now(timezone.utc)

        @firestore.transactional
        def record_dose(transaction):
            snapshot = medicine_ref.get(transaction=transaction)
            if not snapshot.exists:
                return {}
            medicine = snapshot.to_dict() or {}
            if medicine.get("patientUserId") != uid:
                return {}
            if not medicine.get("startDate", "") <= log_date <= medicine.get("endDate", ""):
                raise ValueError("The medicine is not active on this date")
            if log_time not in medicine.get("reminderTimings", []):
                raise ValueError("The time is not part of this medicine schedule")

            logs = list(medicine.get("logs", []))
            existing = next((log for log in logs if log.get("id") == log_id), None)
            if existing:
                if existing.get("date") != log_date or existing.get("time") != log_time:
                    raise ValueError("Dose log does not match this scheduled reminder")
                if existing.get("status") != "Pending":
                    if existing.get("status") == status:
                        medicine["id"] = snapshot.id
                        return medicine
                    raise ValueError("This medicine reminder has already been recorded")
                existing.update({"status": status, "recordedAt": now, "recordedBy": "Patient"})
            else:
                logs.append({
                    "id": log_id,
                    "date": log_date,
                    "time": log_time,
                    "status": status,
                    "recordedAt": now,
                    "recordedBy": "Patient",
                })

            updated_logs = logs[-60:]
            transaction.update(medicine_ref, {"logs": updated_logs, "updatedAt": now})
            medicine.update({"id": snapshot.id, "logs": updated_logs, "updatedAt": now})
            return medicine

        return record_dose(self.db.transaction())

    def complete_patient_appointment(self, uid: str, appointment_id: str, today: date) -> dict:
        server_date = date.today()
        if today < server_date - timedelta(days=1) or today > server_date + timedelta(days=1):
            raise ValueError("The supplied appointment date is invalid")
        now = datetime.now(timezone.utc)
        appointment_ref = self.db.collection("appointments").document(appointment_id)

        @firestore.transactional
        def complete_appointment(transaction):
            snapshot = appointment_ref.get(transaction=transaction)
            if not snapshot.exists:
                return {}
            appointment = snapshot.to_dict() or {}
            if appointment.get("patientUserId") != uid:
                return {}
            if appointment.get("status") != "Upcoming":
                raise ValueError("Only upcoming appointments can be marked completed")
            if str(appointment.get("appointmentDate", "")) > today.isoformat():
                raise ValueError("An appointment cannot be completed before its scheduled date")
            transaction.update(appointment_ref, {"status": "Completed", "updatedAt": now})
            appointment.update({
                "id": snapshot.id,
                "status": "Completed",
                "updatedAt": now,
            })
            return appointment

        return complete_appointment(self.db.transaction())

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
        patient = self.get_patient(uid, payload["patientId"])
        if not patient:
            raise ValueError("Patient not found or access denied")
        item_id = generate_id("MED")
        now = iso_now()
        data = {"id": item_id, "ownerId": uid, "logs": [], **clean_payload(payload),
                "createdAt": now, "updatedAt": now}
        if patient.get("patientUserId"):
            data["patientUserId"] = patient["patientUserId"]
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
        patient = self.get_patient(uid, payload["patientId"])
        if not patient:
            raise ValueError("Patient not found or access denied")
        item_id = generate_id("APT")
        now = iso_now()
        data = {"id": item_id, "ownerId": uid, **clean_payload(payload),
                "createdAt": now, "updatedAt": now}
        if patient.get("patientUserId"):
            data["patientUserId"] = patient["patientUserId"]
        self.db.collection("appointments").document(item_id).set(data)
        return data

    def list_appointments(self, uid: str) -> list[dict]:
        return self.list_owned("appointments", uid)

    def create_followup(self, uid: str, payload: dict) -> dict:
        patient = self.get_patient(uid, payload["patientId"])
        if not patient:
            raise ValueError("Patient not found or access denied")
        item_id = generate_id("FU")
        now = iso_now()
        data = {"id": item_id, "ownerId": uid, "status": "Pending",
                **clean_payload(payload), "createdAt": now, "updatedAt": now}
        if patient.get("patientUserId"):
            data["patientUserId"] = patient["patientUserId"]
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
