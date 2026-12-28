"""Bulk CSV / Excel upload with row-by-row validation.

Templates (first row = headers):
  students:    student_code, full_name, program, year_of_study, previous_gpa, class_name
  assessments: student_code, title, score, max_score, date
  attendance:  student_code, date, present            (present: 1/0, yes/no, P/A)
  assignments: student_code, title, due_date, submitted (1/0, yes/no)

Bad rows are skipped and reported; good rows are imported. Re-uploading the
same assessment/date updates the existing record instead of duplicating it.
"""
from __future__ import annotations

import io
from datetime import date
from typing import Literal

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models import Assessment, AssignmentSubmission, Attendance, ClassGroup, Student, User
from app.schemas import UploadReport
from app.services.student_service import visible_students_query

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

REQUIRED = {
    "students": ["student_code", "full_name"],
    "assessments": ["student_code", "title", "score", "date"],
    "attendance": ["student_code", "date", "present"],
    "assignments": ["student_code", "title", "due_date", "submitted"],
}
MAX_BYTES = 5 * 1024 * 1024
TRUE = {"1", "yes", "y", "true", "p", "present"}
FALSE = {"0", "no", "n", "false", "a", "absent"}


def _read(file: UploadFile, content: bytes) -> pd.DataFrame:
    name = (file.filename or "").lower()
    if name.endswith(".csv"):
        df = pd.read_csv(io.BytesIO(content), dtype=str)
    elif name.endswith((".xlsx", ".xls")):
        df = pd.read_excel(io.BytesIO(content), dtype=str)
    else:
        raise HTTPException(400, "Upload a .csv or .xlsx file")
    df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]
    return df.fillna("")


def _bool(v: str) -> bool:
    v = str(v).strip().lower()
    if v in TRUE:
        return True
    if v in FALSE:
        return False
    raise ValueError(f"'{v}' is not yes/no")


def _date(v: str) -> date:
    return pd.to_datetime(v, dayfirst=False).date()


@router.post("/{kind}", response_model=UploadReport)
async def upload(kind: Literal["students", "assessments", "attendance", "assignments"],
                 file: UploadFile = File(...), db: Session = Depends(get_db),
                 user: User = Depends(require_roles("admin", "teacher"))):
    content = await file.read()
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "File too large (max 5 MB)")
    df = _read(file, content)
    missing = [c for c in REQUIRED[kind] if c not in df.columns]
    if missing:
        raise HTTPException(422, f"Missing required column(s): {', '.join(missing)}")

    visible = {s.student_code: s for s in db.scalars(visible_students_query(user)).all()}
    errors: list[str] = []
    imported = created = 0

    for idx, row in df.iterrows():
        line = idx + 2  # +1 header, +1 for 1-based rows
        code = str(row["student_code"]).strip()
        try:
            if not code:
                raise ValueError("student_code is empty")
            if kind == "students":
                created += _upsert_student(db, row, code, visible, user)
            else:
                student = visible.get(code)
                if not student:
                    raise ValueError(f"unknown student_code '{code}' (or not in your classes)")
                _import_record(db, kind, row, student)
            imported += 1
        except (ValueError, TypeError) as e:
            errors.append(f"Row {line}: {e}")

    db.commit()
    return UploadReport(rows_received=len(df), rows_imported=imported, students_created=created, errors=errors[:100])


def _upsert_student(db: Session, row, code: str, visible: dict, user: User) -> int:
    class_group = None
    if cname := str(row.get("class_name", "")).strip():
        class_group = db.scalar(select(ClassGroup).where(ClassGroup.name == cname))
        if not class_group:
            if user.role != "admin":
                raise ValueError(f"class '{cname}' doesn't exist (ask an admin to create it)")
            class_group = ClassGroup(name=cname, academic_year="", teacher_id=None)
            db.add(class_group)
            db.flush()
        if user.role == "teacher" and class_group.teacher_id != user.id:
            raise ValueError(f"you don't teach class '{cname}'")
    gpa = str(row.get("previous_gpa", "")).strip()
    gpa_val = float(gpa) if gpa else None
    if gpa_val is not None and not 0 <= gpa_val <= 4:
        raise ValueError("previous_gpa must be between 0 and 4")
    fields = dict(
        full_name=str(row["full_name"]).strip(), program=str(row.get("program", "")).strip(),
        year_of_study=int(row.get("year_of_study") or 1), previous_gpa=gpa_val,
    )
    if not fields["full_name"]:
        raise ValueError("full_name is empty")
    existing = db.scalar(select(Student).where(Student.student_code == code))
    if existing:
        if code not in visible:
            raise ValueError(f"student_code '{code}' belongs to another class")
        for k, v in fields.items():
            setattr(existing, k, v)
        if class_group:
            existing.class_group_id = class_group.id
        return 0
    s = Student(student_code=code, class_group_id=class_group.id if class_group else None, **fields)
    if user.role == "teacher" and not class_group:
        raise ValueError("class_name is required so the student is assigned to one of your classes")
    db.add(s)
    db.flush()
    visible[code] = s
    return 1


def _import_record(db: Session, kind: str, row, student: Student) -> None:
    if kind == "assessments":
        max_score = float(row.get("max_score") or 100)
        raw = float(row["score"])
        if max_score <= 0 or not 0 <= raw <= max_score:
            raise ValueError(f"score {raw} must be between 0 and max_score {max_score}")
        title = str(row["title"]).strip()
        rec = db.scalar(select(Assessment).where(Assessment.student_id == student.id, Assessment.title == title))
        rec = rec or Assessment(student_id=student.id, title=title)
        rec.score, rec.date = round(100 * raw / max_score, 1), _date(row["date"])
        db.add(rec)
    elif kind == "attendance":
        d = _date(row["date"])
        rec = db.scalar(select(Attendance).where(Attendance.student_id == student.id, Attendance.date == d))
        rec = rec or Attendance(student_id=student.id, date=d)
        rec.present = _bool(row["present"])
        db.add(rec)
    elif kind == "assignments":
        title = str(row["title"]).strip()
        rec = db.scalar(select(AssignmentSubmission).where(
            AssignmentSubmission.student_id == student.id, AssignmentSubmission.title == title))
        rec = rec or AssignmentSubmission(student_id=student.id, title=title)
        rec.due_date, rec.submitted = _date(row["due_date"]), _bool(row["submitted"])
        db.add(rec)
