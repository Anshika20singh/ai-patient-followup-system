# MediCare AI Firestore Security Specification

## 1. Data Invariants
1. **Authenticated & Email-Verified Access**: Unauthenticated or unverified users cannot read or write clinical data. Patient API requests require a verified Firebase Email/Password identity; staff Firestore and staff API operations require a verified Google identity.
2. **Ownership & Relational Integrity**: Staff-created clinical records (`patients`, `medicines`, `appointments`, `followups`, `activities`) carry an immutable `ownerId` equal to the staff user's `request.auth.uid`.
3. **Patient Record Isolation**: Patient accounts are linked server-side only after matching the verified email and normalized phone number to one existing patient record. The backend scopes patient profile and child-record access to that `patientUserId`; patient clients cannot use staff CRUD APIs or directly read Firestore clinical collections.
4. **Referential Parent Existence**: Every `medicines`, `appointments`, `followups`, and `patientMessages` document must reference a parent patient record owned by the same staff user. Child records copy the parent's optional `patientUserId` so the backend can return only that patient's linked data.
5. **Anti-Privilege-Escalation on Staff Profiles**: Users creating `/users/{userId}` cannot self-assign `role == 'Admin'` unless they are the bootstrapped admin. Users cannot change their `role` or `uid` on update.
6. **Strict Schema & Boundary Enforcement**: Every client-writable document validates required/allowed keys (`hasAll` + `hasOnly`), string `.size()` limits, bounded array `.size()` limits, regex IDs (`^[a-zA-Z0-9_\\-]+$`), and server-enforced `request.time` timestamps.
7. **Prescription Authorization**: Only staff can create, edit or remove official prescriptions. A patient may record their own medicine dose and mark their own due appointments completed through scoped patient APIs.
8. **Terminal State Protection**: Completed or Cancelled appointments cannot be arbitrarily mutated back by non-admins without an explicit valid status transition; completed follow-ups require reopening by the owner or admin.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Patient Read**: Anonymous/null auth attempting `get /patients/PAT-1042` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email: "singhanshika5005@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role**: Normal user creating `/users/{uid}` with `role: "Admin"` -> `PERMISSION_DENIED`.
4. **Shadow/Ghost Field Injection**: Creating a patient with extra key `isAdminOverride: true` -> `PERMISSION_DENIED`.
5. **Cross-Tenant Identity Spoofing**: User A creating a patient with `ownerId: "user_B"` -> `PERMISSION_DENIED`.
6. **Orphaned Medicine Schedule**: Creating `/medicines/MED-999` referencing non-existent `patientId: "PAT-MISSING"` -> `PERMISSION_DENIED`.
7. **Cross-Owner Child Record**: User A creating `/appointments/APT-999` referencing User B's `patientId` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/patients/bad$id..slash` with invalid ID characters -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (Oversized String)**: Patient `careSummary` > 1500 chars or `medicineName` > 140 chars -> `PERMISSION_DENIED`.
10. **Unbounded Array Injection**: Medicine `reminderTimings` with > 8 entries or `logs` > 60 entries -> `PERMISSION_DENIED`.
11. **Client Timestamp Forgery**: Creating a patient with forged past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **Blanket Query Scraping**: Calling `list /patients` without filtering by `ownerId == request.auth.uid` as a non-admin -> `PERMISSION_DENIED`.
13. **Patient Staff-API Access**: A verified Email/Password patient token calling `/api/patients` or `/api/medicines` -> `403 STAFF ACCESS REQUIRED`.
14. **Unlinked Patient Read**: A patient token without a server-side patient link calling `/api/patient/me` -> `404`, without returning another patient record.
15. **Patient Prescription Mutation**: A patient client attempting to create or alter a medicine prescription directly in Firestore -> `PERMISSION_DENIED`.
