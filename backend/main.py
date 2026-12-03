import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from firebase_admin import auth

from config import settings
from routes import ai, clinical, patients, patient_portal
from services.firestore_service import FirestoreService, initialize_firebase


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("medicare-api")

db = None
service = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global db, service
    try:
        db = initialize_firebase(settings)
        service = FirestoreService(db)
        logger.info("MediCare API started with Firestore")
    except Exception as exc:
        db = None
        service = None
        logger.error("Firestore startup unavailable: %s", exc)
    yield
    logger.info("MediCare API stopped")


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Secure patient follow-up and medicine reminder API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={"detail": exc.errors(), "message": "Request validation failed"},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


def verify_firebase_token(token: str) -> dict:
    return auth.verify_id_token(token, check_revoked=True)


def get_service() -> FirestoreService:
    if service is None:
        raise HTTPException(
            status_code=503,
            detail="Firestore is not configured. Set Firebase credentials on the backend.",
        )
    return service


def get_settings():
    return settings


@app.get("/health")
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "MediCare AI API",
        "environment": settings.app_env,
    }


app.include_router(patients.router, prefix=settings.api_prefix)
app.include_router(clinical.router, prefix=settings.api_prefix)
app.include_router(ai.router, prefix=settings.api_prefix)
app.include_router(patient_portal.auth_router, prefix=settings.api_prefix)
app.include_router(patient_portal.router, prefix=settings.api_prefix)
