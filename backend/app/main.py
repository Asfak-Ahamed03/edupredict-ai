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
def health():
    return {"status": "ok"}