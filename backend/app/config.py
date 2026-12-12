"""Application configuration for NexaCore Command."""

from pathlib import Path
from pydantic_settings import BaseSettings


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    app_name: str = "NexaCore Command API"
    jwt_secret: str = "nexacore-command-dev-secret-change-in-production-2026"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 24

    # Data mode: "local" (JSON persistence) or "firebase" (Firestore + Firebase Auth)
    data_mode: str = "local"
    demo_db_path: str = str(BASE_DIR / "data" / "demo_db.json")
    upload_dir: str = str(BASE_DIR / "uploads")

    # Optional Firebase Admin credentials
    firebase_project_id: str = ""
    firebase_service_account_path: str = ""

    # CORS origins for local Vite dev server and Firebase Hosting
    cors_origins: str = "http://localhost:5174,http://127.0.0.1:5174,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"

    model_config = {
        "env_file": str(BASE_DIR / ".env"),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


settings = Settings()
