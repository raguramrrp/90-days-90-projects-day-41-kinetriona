from __future__ import annotations

from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "KINETRIONA"
    APP_ENV: str = "development"
    DEBUG: bool = False
    SECRET_KEY: str = "kinetriona-dev-secret-change-in-production-9f8a7c6b5d4e3f2a"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    DATABASE_URL: str = f"sqlite:///{(ROOT_DIR / 'backend' / 'kinetriona.db').as_posix()}"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8041,http://127.0.0.1:8041"

    MAX_UPLOAD_SIZE_MB: int = 25
    UPLOAD_DIR: str = str(ROOT_DIR / "data" / "uploads")
    MODEL_ARTIFACT_DIR: str = str(ROOT_DIR / "data" / "models")
    DATASET_DIR: str = str(ROOT_DIR / "data" / "datasets")

    HEALTH_WEIGHT_SENSOR: float = 0.30
    HEALTH_WEIGHT_FAILURE_RISK: float = 0.35
    HEALTH_WEIGHT_ANOMALY: float = 0.20
    HEALTH_WEIGHT_QUALITY: float = 0.15

    MQTT_BROKER_HOST: str = ""
    MQTT_BROKER_PORT: int = 1883
    OPCUA_ENDPOINT_URL: str = ""
    MODBUS_TCP_HOST: str = ""
    MODBUS_TCP_PORT: int = 502

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


settings = Settings()

Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
Path(settings.MODEL_ARTIFACT_DIR).mkdir(parents=True, exist_ok=True)
Path(settings.DATASET_DIR).mkdir(parents=True, exist_ok=True)
