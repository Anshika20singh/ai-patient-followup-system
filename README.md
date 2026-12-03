
# MediCare AI – Patient Follow-up System

## About the Project
MediCare AI is a healthcare management application designed to support patient follow-ups, medicine reminders, appointment management, and staff monitoring.

## Key Features
- Staff Login with Google Authentication
- Patient registration with verified email and secure Firebase password authentication
- Patient-specific portal linked to a staff-created patient record
- Patient profile, prescription schedule, medicine adherence, appointments and health-history views
- Patient-facing medicine/appointment notifications and staff-to-patient messages
- Patient Management
- Medicine Management
- Appointment Tracking
- Patient Follow-up Management
- Attention Center
- Dashboard for Staff
- AI-powered Healthcare Assistance

## Technologies Used
- React.js
- TypeScript
- Vite
- Firebase
- Python
- FastAPI
- Google Gemini AI
- Firestore

## Installation and Setup

### 1. Clone the repository
```bash
git clone https://github.com/Anshika20singh/ai-patient-followup-system.git
cd ai-patient-followup-system
```

### 2. Install frontend dependencies
```bash
npm install
```

### 3. Start the frontend
```bash
npm run dev
```

### 4. Configure and start the Python backend

Open a second terminal:
```bash
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Frontend: `http://localhost:3000`

Backend API documentation: `http://localhost:8000/docs`

Backend health: `http://localhost:8000/api/health`

## Frontend Environment Variables

Set in Vercel or local `.env`:

- `VITE_API_BASE_URL`: Backend URL, for example `https://your-backend.onrender.com`.
  The local development default is `http://localhost:8000`.

Never put Gemini API keys or Firebase Admin credentials in frontend variables.

## Patient Portal Setup

1. In Firebase Authentication, enable the **Email/Password** provider and configure an email
   verification template and authorized domains.
2. Deploy the repository's `firestore.rules`. Staff records remain scoped to the signed-in staff
   account; patient credentials cannot create or change clinical prescriptions.
3. Configure the backend Firebase Admin credentials and frontend `VITE_API_BASE_URL` as described
   above. Patient record linking and portal data APIs require this backend.
4. A staff user must first create the patient's record with the patient's email and phone number.
   The patient registers with that same email and phone, verifies their email, then links the record.
   Passwords are managed and hashed by Firebase Authentication and are never stored in MediCare AI.

### Patient API

- `POST /api/patient-auth/link` — link a verified patient account to a matching clinic record.
- `GET /api/patient/me` — load the linked patient's profile, prescriptions, appointments,
  follow-ups and staff messages.
- `PATCH /api/patient/me` — edit permitted profile fields (name, phone and address).
- `PATCH /api/patient/medicines/{medicine_id}/dose` — record today's dose as taken or missed.
- `PATCH /api/patient/appointments/{appointment_id}/complete` — complete an appointment on or
  after its scheduled date.

Patient routes require a verified Firebase Email/Password account. Existing staff REST routes
require a verified Google-authenticated staff account. Patient reads and updates are scoped by the
server-side patient-account link; the Firestore Admin SDK credentials must remain backend-only.

## Render Backend Environment Variables

- `APP_ENV=production`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_DATABASE_ID`
- `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON`
- `GEMINI_API_KEY`
- `GEMINI_MODEL=gemini-2.0-flash`
- `CORS_ORIGINS`

Render start command:
```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

## Project Objective
To simplify healthcare follow-up activities and help healthcare staff manage patient-related information more efficiently.

## Developer
**Anshika**  
BCA (AI & DS)
