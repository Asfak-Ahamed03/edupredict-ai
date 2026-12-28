"""Business logic shared by the routes: access control, features, predictions."""
from __future__ import annotations

from datetime import date, datetime, time, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ClassGroup, Prediction, Student, User
from app.services.ml_service import get_ml_service
from ml.features import StudentFeatures, build_features


def visible_students_query(user: User):
    """Admins see everyone; teachers see students in classes they teach."""
    q = select(Student)
    if user.role == "teacher":
        q = q.join(ClassGroup).where(ClassGroup.teacher_id == user.id)
    elif user.role != "admin":
        q = q.where(Student.user_id == user.id)
    return q


def get_student_for_user(db: Session, student_id: int, user: User) -> Student:
    student = db.scalar(visible_students_query(user).where(Student.id == student_id))
    if not student:
        # 404 rather than 403 so we don't reveal which student IDs exist
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not found")
    return student


def _records(student: Student, as_of: date | None):
    """The student's records, optionally only those that existed on `as_of`."""
    keep = (lambda d: d <= as_of) if as_of else (lambda d: True)
    attendance = sorted((a for a in student.attendance if keep(a.date)), key=lambda a: a.date)
    assessments = sorted((a for a in student.assessments if keep(a.date)), key=lambda a: a.date)
    submissions = [s for s in student.submissions if keep(s.due_date)]
    return attendance, assessments, submissions


def features_for(student: Student, as_of: date | None = None) -> StudentFeatures:
    attendance, assessments, submissions = _records(student, as_of)
    return build_features(
        attendance=[a.present for a in attendance],
        scores=[a.score for a in assessments],
        submissions=[s.submitted for s in submissions],
        previous_gpa=student.previous_gpa,
    )


def has_enough_data(student: Student, as_of: date | None = None) -> bool:
    """Don't predict from almost nothing: need some attendance and 2+ assessments."""
    attendance, assessments, _ = _records(student, as_of)
    return len(attendance) >= 5 and len(assessments) >= 2


def predict_student(db: Session, student: Student, as_of: date | None = None) -> Prediction | None:
    """Score a student now, or as they looked on `as_of` (used to build risk history)."""
    if not has_enough_data(student, as_of):
        return None
    f = features_for(student, as_of)
    result = get_ml_service().predict(f)
    pred = Prediction(
        student_id=student.id,
        risk_probability=result["risk_probability"],
        risk_level=result["risk_level"],
        predicted_next_score=result["predicted_next_score"],
        features=f.as_dict(),
        factors=result["factors"],
        suggested_action=result["suggested_action"],
        model_version=result["model_version"],
    )
    if as_of:
        pred.created_at = datetime.combine(as_of, time(17, 0), tzinfo=timezone.utc)
    db.add(pred)
    return pred


def latest_prediction(student: Student) -> Prediction | None:
    return student.predictions[-1] if student.predictions else None