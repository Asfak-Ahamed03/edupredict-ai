from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "EduPredict AI"
    # SQLite works out of the box; switch to PostgreSQL via .env, e.g.
    # DATABASE_URL=postgresql+psycopg://edupredict:edupredict@localhost:5432/edupredict
    database_url: str = "sqlite:///./edupredict.db"
    secret_key: str = "dev-only-secret-change-me-in-production-0123456789"  # set SECRET_KEY in .env
    access_token_expire_minutes: int = 60 * 8
    cors_origins: list[str] = ["http://localhost:5173"]

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str) -> str:
        """Hosts such as Render hand out postgres:// or postgresql:// URLs.
        SQLAlchemy needs the driver named, so rewrite them to postgresql+psycopg://."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url


settings = Settings()