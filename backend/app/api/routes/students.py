from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import Intervention, Student, User
from app.schemas import (InterventionCreate, InterventionOut, InterventionUpdate, Overview, PredictionOut,
                         StudentDetail, StudentSummary)
from app.services.ml_service import get_ml_service
from app.services.student_service import (features_for, get_student_for_user, has_enough_data, latest_prediction,
                                          predict_student, visible_students_query)

router = APIRouter(prefix="/api", tags=["students"])
staff = require_roles("admin", "teacher")


def _summary(s: Student) -> StudentSummary:
    p = latest_prediction(s)
    f = features_for(s) if has_enough_data(s) else None
    return StudentSummary(
        id=s.id, student_code=s.student_code, full_name=s.full_name, program=s.program,
        year_of_study=s.year_of_study, class_name=s.class_group.name if s.class_group else None,
        attendance_rate=f.attendance_rate if f else None, assessment_avg=f.assessment_avg if f else None,
        risk_probability=p.risk_probability if p else None, risk_level=p.risk_level if p else None,
        open_interventions=sum(i.status == "planned" for i in s.interventions),
        top_factors=[f["label"] for f in (p.factors if p else []) if f["impact"] > 0.02][:2],
    )


def _intervention_out(i: Intervention) -> InterventionOut:
    return InterventionOut.model_validate({**i.__dict__, "teacher_name": i.teacher.full_name})


def _detail(s: Student) -> StudentDetail:
    p = latest_prediction(s)
    return StudentDetail(
        **_summary(s).model_dump(),
        previous_gpa=s.previous_gpa,
        assessments=s.assessments,
        attendance_sessions=len(s.attendance),
        latest_prediction=PredictionOut.model_validate(p) if p else None,
        risk_history=[{"date": x.created_at.isoformat(), "risk_probability": x.risk_probability,
                       "risk_level": x.risk_level, "model_version": x.model_version} for x in s.predictions],
        thresholds=get_ml_service().thresholds,
        interventions=[_intervention_out(i) for i in s.interventions],
    )


@router.get("/overview", response_model=Overview)
def overview(db: Session = Depends(get_db), user: User = Depends(staff)):
    students = db.scalars(visible_students_query(user)).all()
    levels = [p.risk_level if (p := latest_prediction(s)) else None for s in students]
    return Overview(
        total_students=len(students),
        high_risk=levels.count("high"), medium_risk=levels.count("medium"), low_risk=levels.count("low"),
        not_assessed=levels.count(None),
        open_interventions=sum(i.status == "planned" for s in students for i in s.interventions),
        model_version=get_ml_service().version,
        thresholds=get_ml_service().thresholds,
    )


@router.get("/students", response_model=list[StudentSummary])
def list_students(
    search: str | None = None,
    risk: str | None = Query(None, pattern="^(low|medium|high)$"),
    db: Session = Depends(get_db), user: User = Depends(staff),
):
    q = visible_students_query(user)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Student.full_name.ilike(like), Student.student_code.ilike(like)))
    rows = [_summary(s) for s in db.scalars(q).all()]
    if risk:
        rows = [r for r in rows if r.risk_level == risk]
    return sorted(rows, key=lambda r: -(r.risk_probability or -1))


@router.get("/students/me", response_model=StudentDetail)
def my_record(db: Session = Depends(get_db), user: User = Depends(require_roles("student"))):
    s = db.scalar(visible_students_query(user))
    if not s:
        raise HTTPException(404, "No student record linked to this account")
    # Students see their own performance, but not risk scores or staff notes.
    return _detail(s).model_copy(update={
        "risk_probability": None, "risk_level": None, "latest_prediction": None,
        "risk_history": [], "interventions": [], "open_interventions": 0, "top_factors": [],
    })


@router.get("/students/{student_id}", response_model=StudentDetail)
def student_detail(student_id: int, db: Session = Depends(get_db), user: User = Depends(staff)):
    return _detail(get_student_for_user(db, student_id, user))


@router.post("/predictions/run")
def run_predictions(db: Session = Depends(get_db), user: User = Depends(staff)):
    """Re-score every student this user can see (e.g. after an upload)."""
    students = db.scalars(visible_students_query(user)).all()
    done = sum(predict_student(db, s) is not None for s in students)
    db.commit()
    return {"scored": done, "skipped_insufficient_data": len(students) - done}


@router.post("/students/{student_id}/interventions", response_model=InterventionOut, status_code=201)
def add_intervention(student_id: int, body: InterventionCreate, db: Session = Depends(get_db),
                     user: User = Depends(staff)):
    s = get_student_for_user(db, student_id, user)
    i = Intervention(student_id=s.id, teacher_id=user.id, **body.model_dump())
    db.add(i)
    db.commit()
    db.refresh(i)
    return _intervention_out(i)


@router.patch("/interventions/{intervention_id}", response_model=InterventionOut)
def update_intervention(intervention_id: int, body: InterventionUpdate, db: Session = Depends(get_db),
                        user: User = Depends(staff)):
    i = db.get(Intervention, intervention_id)
    if not i:
        raise HTTPException(404, "Intervention not found")
    get_student_for_user(db, i.student_id, user)  # access check
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(i, k, v)
    db.commit()
    return _intervention_out(i)


@router.get("/ml/model-info")
def model_info(_: User = Depends(staff)):
    return get_ml_service().metadata