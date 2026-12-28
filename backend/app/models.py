"""Database tables (SQLAlchemy 2.0 style).

User ──< ClassGroup (teacher) ──< Student ──< Assessment
                                         ├──< Attendance
                                         ├──< AssignmentSubmission
                                         ├──< Prediction
                                         └──< Intervention >── User (teacher)
"""
from __future__ import annotations

from datetime import date, datetime, timezone

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))  # admin | teacher | student
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    classes: Mapped[list[ClassGroup]] = relationship(back_populates="teacher")


class ClassGroup(Base):
    __tablename__ = "class_groups"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)       # e.g. "CS-Y2-A"
    academic_year: Mapped[str] = mapped_column(String(20))           # e.g. "2026/27"
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))

    teacher: Mapped[User | None] = relationship(back_populates="classes")
    students: Mapped[list[Student]] = relationship(back_populates="class_group")


class Student(Base):
    __tablename__ = "students"
    id: Mapped[int] = mapped_column(primary_key=True)
    student_code: Mapped[str] = mapped_column(String(30), unique=True, index=True)  # e.g. STU-1024
    full_name: Mapped[str] = mapped_column(String(120))
    program: Mapped[str] = mapped_column(String(120), default="")
    year_of_study: Mapped[int] = mapped_column(Integer, default=1)
    previous_gpa: Mapped[float | None] = mapped_column(Float)
    class_group_id: Mapped[int | None] = mapped_column(ForeignKey("class_groups.id"))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), unique=True)  # login for student role

    class_group: Mapped[ClassGroup | None] = relationship(back_populates="students")
    assessments: Mapped[list[Assessment]] = relationship(cascade="all, delete-orphan", order_by="Assessment.date")
    attendance: Mapped[list[Attendance]] = relationship(cascade="all, delete-orphan", order_by="Attendance.date")
    submissions: Mapped[list[AssignmentSubmission]] = relationship(cascade="all, delete-orphan")
    predictions: Mapped[list[Prediction]] = relationship(cascade="all, delete-orphan", order_by="Prediction.created_at")
    interventions: Mapped[list[Intervention]] = relationship(cascade="all, delete-orphan", order_by="Intervention.created_at")


class Assessment(Base):
    __tablename__ = "assessments"
    __table_args__ = (UniqueConstraint("student_id", "title"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    score: Mapped[float] = mapped_column(Float)      # normalised to 0-100 on upload
    date: Mapped[date] = mapped_column(Date)


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("student_id", "date"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    date: Mapped[date] = mapped_column(Date)
    present: Mapped[bool] = mapped_column(Boolean)


class AssignmentSubmission(Base):
    __tablename__ = "assignment_submissions"
    __table_args__ = (UniqueConstraint("student_id", "title"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    due_date: Mapped[date] = mapped_column(Date)
    submitted: Mapped[bool] = mapped_column(Boolean)


class Prediction(Base):
    """Every prediction is stored, so risk history and model versions are auditable."""
    __tablename__ = "predictions"
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    risk_probability: Mapped[float] = mapped_column(Float)
    risk_level: Mapped[str] = mapped_column(String(10))
    predicted_next_score: Mapped[float] = mapped_column(Float)
    features: Mapped[dict] = mapped_column(JSON)
    factors: Mapped[list] = mapped_column(JSON)
    suggested_action: Mapped[str] = mapped_column(Text)
    model_version: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Intervention(Base):
    __tablename__ = "interventions"
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action_type: Mapped[str] = mapped_column(String(40))  # meeting | tutoring | counselling | parent_contact | other
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="planned")  # planned | completed | cancelled
    scheduled_for: Mapped[date | None] = mapped_column(Date)
    outcome: Mapped[str | None] = mapped_column(Text)
    # Teachers can disagree with the model; recorded for later review of model errors
    prediction_disputed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    teacher: Mapped[User] = relationship()
