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
- Dashboard for staff

## Technologies Used
- React.js
- TypeScript
- Vite
- Firebase
- CSS

## Installation and Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/Anshika20singh/ai-patient-followup-system.git
   ```

2. Open the project folder:
   ```bash
   cd ai-patient-followup-system
   ```

3. Install frontend dependencies:
   ```bash
   npm install
   ```

4. Start the frontend development server:
   ```bash
   npm run dev
   ```

5. Configure and start the Python backend in a second terminal:
   ```bash
   cd backend
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   copy .env.example .env
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```

6. Open `http://localhost:3000`. API documentation is available at
   `http://localhost:8000/docs` and health at `http://localhost:8000/health`.

## Frontend Environment Variables

Set these in Vercel or the local `.env` file:

- `VITE_API_BASE_URL`: Public backend origin, for example `https://medicare-api.onrender.com`.

Do not put `GEMINI_API_KEY`, Firebase Admin credentials, or service-account JSON in a
`VITE_` variable. Vite variables are exposed to browser JavaScript.

## Render Backend Environment Variables

- `APP_ENV=production`
- `FIREBASE_PROJECT_ID`: Existing Firebase project ID.
- `FIREBASE_DATABASE_ID`: Existing named Firestore database ID, or `(default)`.
- `GOOGLE_APPLICATION_CREDENTIALS`: Absolute path to the service-account JSON file, or
  `FIREBASE_SERVICE_ACCOUNT_JSON` containing the full JSON.
- `GEMINI_API_KEY`: Server-only Gemini API key.
- `GEMINI_MODEL`: Optional, defaults to `gemini-2.0-flash`.
- `CORS_ORIGINS`: Vercel frontend origins separated by commas.

Render start command:

```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

## Project Objective
To simplify healthcare follow-up activities and help healthcare staff manage patient-related information more efficiently.

## Developer
**Anshika**  
BCA (AI & DS)
