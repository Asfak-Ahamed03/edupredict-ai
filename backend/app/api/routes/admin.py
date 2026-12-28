"""Admin-only endpoints: people, classes and institution-wide insight."""
from __future__ import annotations

from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import hash_password, require_roles
from app.models import ClassGroup, Intervention, Student, User
from app.schemas import Role
from app.services.student_service import latest_prediction

router = APIRouter(prefix="/api/admin", tags=["admin"])
admin = require_roles("admin")


# ---------- schemas ----------
class AdminUserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: Role
    is_active: bool
    created_at: str
    classes: list[str]
    student_code: str | None


class AdminUserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8)
    role: Role
    student_code: str | None = None  # links a student login to an existing record


class AdminUserUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=120)
    is_active: bool | None = None


class ClassOut(BaseModel):
    id: int
    name: str
    academic_year: str
    teacher_id: int | None
    teacher_name: str | None
    students: int
    high: int
    medium: int
    low: int
    not_assessed: int
    high_with_support: int


class ClassCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    academic_year: str = Field("", max_length=20)
    teacher_id: int | None = None


class ClassUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=80)
    academic_year: str | None = Field(None, max_length=20)
    teacher_id: int | None = None
    clear_teacher: bool = False


# ---------- helpers ----------
def _user_out(u: User, db: Session) -> AdminUserOut:
    code = db.scalar(select(Student.student_code).where(Student.user_id == u.id)) if u.role == "student" else None
    return AdminUserOut(id=u.id, email=u.email, full_name=u.full_name, role=u.role, is_active=u.is_active,
                        created_at=u.created_at.isoformat(), classes=sorted(c.name for c in u.classes), student_code=code)


def _check_teacher(db: Session, teacher_id: int | None) -> None:
    if teacher_id is None:
        return
    t = db.get(User, teacher_id)
    if not t or t.role != "teacher":
        raise HTTPException(422, "teacher_id must belong to a teacher account")
    if not t.is_active:
        raise HTTPException(422, "That teacher account is deactivated")


def _has_support(s: Student) -> bool:
    return any(i.status in ("planned", "completed") for i in s.interventions)


def _class_out(c: ClassGroup) -> ClassOut:
    levels = Counter((p.risk_level if (p := latest_prediction(s)) else "none") for s in c.students)
    high_supported = sum(1 for s in c.students if (p := latest_prediction(s)) and p.risk_level == "high" and _has_support(s))
    return ClassOut(id=c.id, name=c.name, academic_year=c.academic_year, teacher_id=c.teacher_id,
                    teacher_name=c.teacher.full_name if c.teacher else None, students=len(c.students),
                    high=levels["high"], medium=levels["medium"], low=levels["low"], not_assessed=levels["none"],
                    high_with_support=high_supported)


# ---------- people ----------
@router.get("/users", response_model=list[AdminUserOut])
def list_users(db: Session = Depends(get_db), _: User = Depends(admin)):
    users = db.scalars(select(User).order_by(User.role, User.full_name)).all()
    return [_user_out(u, db) for u in users]


@router.post("/users", response_model=AdminUserOut, status_code=201)
def create_user(body: AdminUserCreate, db: Session = Depends(get_db), _: User = Depends(admin)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    student = None
    if body.role == "student":
        if not body.student_code:
            raise HTTPException(422, "Student accounts need a student code to link to")
        student = db.scalar(select(Student).where(Student.student_code == body.student_code.strip()))
        if not student:
            raise HTTPException(422, f"No student record with code {body.student_code}")
        if student.user_id:
            raise HTTPException(409, f"{student.student_code} already has a login")
    u = User(email=email, full_name=body.full_name.strip(), hashed_password=hash_password(body.password), role=body.role)
    db.add(u)
    db.flush()
    if student:
        student.user_id = u.id
    db.commit()
    return _user_out(u, db)


@router.patch("/users/{user_id}", response_model=AdminUserOut)
def update_user(user_id: int, body: AdminUserUpdate, db: Session = Depends(get_db), me: User = Depends(admin)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    if body.is_active is False and u.id == me.id:
        raise HTTPException(422, "You can't deactivate your own account")
    if body.full_name is not None:
        u.full_name = body.full_name.strip()
    if body.is_active is not None:
        u.is_active = body.is_active
    db.commit()
    return _user_out(u, db)


# ---------- classes ----------
@router.get("/classes", response_model=list[ClassOut])
def list_classes(db: Session = Depends(get_db), _: User = Depends(admin)):
    return [_class_out(c) for c in db.scalars(select(ClassGroup).order_by(ClassGroup.name)).all()]


@router.post("/classes", response_model=ClassOut, status_code=201)
def create_class(body: ClassCreate, db: Session = Depends(get_db), _: User = Depends(admin)):
    if db.scalar(select(ClassGroup).where(func.lower(ClassGroup.name) == body.name.strip().lower())):
        raise HTTPException(409, f"A class called {body.name} already exists")
    _check_teacher(db, body.teacher_id)
    c = ClassGroup(name=body.name.strip(), academic_year=body.academic_year.strip(), teacher_id=body.teacher_id)
    db.add(c)
    db.commit()
    db.refresh(c)
    return _class_out(c)


@router.patch("/classes/{class_id}", response_model=ClassOut)
def update_class(class_id: int, body: ClassUpdate, db: Session = Depends(get_db), _: User = Depends(admin)):
    c = db.get(ClassGroup, class_id)
    if not c:
        raise HTTPException(404, "Class not found")
    if body.name and body.name.strip().lower() != c.name.lower():
        if db.scalar(select(ClassGroup).where(func.lower(ClassGroup.name) == body.name.strip().lower())):
            raise HTTPException(409, f"A class called {body.name} already exists")
        c.name = body.name.strip()
    if body.academic_year is not None:
        c.academic_year = body.academic_year.strip()
    if body.clear_teacher:
        c.teacher_id = None
    elif body.teacher_id is not None:
        _check_teacher(db, body.teacher_id)
        c.teacher_id = body.teacher_id
    db.commit()
    db.refresh(c)
    return _class_out(c)


# ---------- institution insight ----------
@router.get("/insights")
def insights(db: Session = Depends(get_db), _: User = Depends(admin)):
    students = db.scalars(select(Student)).all()
    high = [s for s in students if (p := latest_prediction(s)) and p.risk_level == "high"]
    unsupported = sorted((s for s in high if not _has_support(s)),
                         key=lambda s: -latest_prediction(s).risk_probability)
    interventions = db.scalars(select(Intervention)).all()
    status_counts = Counter(i.status for i in interventions)
    by_type = Counter(i.action_type for i in interventions)
    return {
        "students": len(students),
        "high": len(high),
        "high_with_support": len(high) - len(unsupported),
        "unsupported": [
            {"id": s.id, "student_code": s.student_code, "full_name": s.full_name,
             "class_name": s.class_group.name if s.class_group else None,
             "teacher_name": s.class_group.teacher.full_name if s.class_group and s.class_group.teacher else None,
             "risk_probability": latest_prediction(s).risk_probability}
            for s in unsupported
        ],
        "interventions": {
            "total": len(interventions),
            "planned": status_counts["planned"], "completed": status_counts["completed"], "cancelled": status_counts["cancelled"],
            "disputed": sum(i.prediction_disputed for i in interventions),
            "by_type": dict(by_type),
        },
        "unassigned_classes": db.scalar(select(func.count()).select_from(ClassGroup).where(ClassGroup.teacher_id.is_(None))),
        "unclassed_students": sum(1 for s in students if s.class_group_id is None),
    }
