"""Request/response shapes (Pydantic v2)."""
from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

Role = Literal["admin", "teacher", "student"]
RiskLevel = Literal["low", "medium", "high"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---- auth / users ----
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(ORM):
    id: int
    email: EmailStr
    full_name: str
    role: Role


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2)
    password: str = Field(min_length=8)
    role: Role


# ---- students ----
class Factor(BaseModel):
    feature: str
    label: str
    value: float
    impact: float
    text: str


class PredictionOut(ORM):
    id: int
    risk_probability: float
    risk_level: RiskLevel
    predicted_next_score: float
    features: dict[str, float]
    factors: list[Factor]
    suggested_action: str
    model_version: str
    created_at: datetime


class StudentSummary(ORM):
    id: int
    student_code: str
    full_name: str
    program: str
    year_of_study: int
    class_name: str | None = None
    attendance_rate: float | None = None
    assessment_avg: float | None = None
    risk_probability: float | None = None
    risk_level: RiskLevel | None = None
    open_interventions: int = 0
    top_factors: list[str] = []  # labels of the factors raising risk most


class AssessmentOut(ORM):
    title: str
    score: float
    date: date


class InterventionCreate(BaseModel):
    action_type: Literal["meeting", "tutoring", "counselling", "parent_contact", "other"]
    notes: str = ""
    scheduled_for: date | None = None
    prediction_disputed: bool = False


class InterventionUpdate(BaseModel):
    status: Literal["planned", "completed", "cancelled"] | None = None
    outcome: str | None = None
    notes: str | None = None


class InterventionOut(ORM):
    id: int
    action_type: str
    notes: str
    status: str
    scheduled_for: date | None
    outcome: str | None
    prediction_disputed: bool
    created_at: datetime
    teacher_name: str


class StudentDetail(StudentSummary):
    previous_gpa: float | None
    assessments: list[AssessmentOut]
    attendance_sessions: int
    latest_prediction: PredictionOut | None
    risk_history: list[dict]
    thresholds: dict[str, float]
    interventions: list[InterventionOut]


class Overview(BaseModel):
    total_students: int
    high_risk: int
    medium_risk: int
    low_risk: int
    not_assessed: int
    open_interventions: int
    model_version: str | None
    thresholds: dict[str, float]  # {"high": .., "review": ..} from the trained model


class UploadReport(BaseModel):
    rows_received: int
    rows_imported: int
    students_created: int
    errors: list[str]