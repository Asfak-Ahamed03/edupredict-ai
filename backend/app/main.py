from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import admin, auth, students, uploads
from app.core.config import settings

# Tables are created and changed only by Alembic migrations: run `alembic upgrade head`.

app = FastAPI(
    title=settings.app_name,
    description="Explainable early-warning system for student academic risk. "
                "Predictions are decision-support signals for staff, not judgements about students.",
    version="0.1.0",
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])



@app.middleware("http")
async def no_store(request: Request, call_next):
    """Responses hold private student data: no browser, proxy or CDN may cache them."""
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router)
app.include_router(students.router)
app.include_router(uploads.router)
app.include_router(admin.router)


@app.get("/api/health")
def health(check: str | None = None):
    """Liveness check. `?check=db` also tests the database, for diagnosing a deployment.

    It reports only the database type, whether a query works and the kind of error.
    Connection strings and passwords are never included.
    """
    if check != "db":
        return {"status": "ok"}
    import re

    from sqlalchemy import text

    from app.core.database import engine

    info = {"status": "ok", "database_type": engine.dialect.name}
    try:
        with engine.connect() as conn:
            info["users"] = conn.execute(text("SELECT count(*) FROM users")).scalar()
        info["database"] = "ok"
    except Exception as e:  # noqa: BLE001  (diagnostic endpoint: report any failure)
        message = str(e).splitlines()[0] if str(e) else ""
        message = re.sub(r"\w+://[^\s]+", "[connection string hidden]", message)
        info.update(status="error", database="error", error_type=type(e).__name__, error=message[:200])
    return info