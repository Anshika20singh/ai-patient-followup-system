
# MediCare AI – Patient Follow-up System

## About the Project
MediCare AI is a healthcare management application designed to support patient follow-ups, medicine reminders, appointment management, and staff monitoring.

## Key Features
- Admin Login with Google Authentication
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

Never put Gemini API keys or Firebase Admin credentials in frontend variables.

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
