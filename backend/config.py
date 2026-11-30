import json
import os
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "MediCare AI API"
    app_env: str = "development"
    api_prefix: str = "/api"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    firebase_project_id: str = ""
    firebase_database_id: str = "(default)"
    firebase_service_account_json: str = ""
    google_application_credentials: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        values = [item.strip() for item in self.cors_origins.split(",") if item.strip()]
        return values or ["http://localhost:3000"]

    @property
    def service_account_dict(self) -> dict | None:
        raw = self.firebase_service_account_json.strip()
        if raw:
            return json.loads(raw)
        if self.google_application_credentials:
            path = Path(self.google_application_credentials)
            if path.exists():
                return json.loads(path.read_text(encoding="utf-8"))
        return None


settings = Settings()
