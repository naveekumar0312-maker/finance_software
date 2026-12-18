from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "FinanceBook 100"
    APP_ENV: str = "development"
    DEBUG: bool = False
    SECRET_KEY: str = "dev-insecure-secret-key-change-in-production-32bytes"

    DATABASE_URL: str = "sqlite:///./data/financebook100.db"
    BUSINESS_TIMEZONE: str = "Asia/Kolkata"

    SESSION_COOKIE_NAME: str = "fb100_session"
    CSRF_COOKIE_NAME: str = "fb100_csrf"
    SESSION_EXPIRE_MINUTES: int = 720
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"

    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_WINDOW_SECONDS: int = 300

    UPLOAD_DIR: Path = Path("./data/uploads")

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: object) -> List[str]:
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        if isinstance(v, list):
            return v
        return []


@lru_cache
def get_settings() -> Settings:
    return Settings()
