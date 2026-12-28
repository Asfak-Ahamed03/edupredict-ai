"""Fill the database with demo users, classes and 80 fictional students.

Usage:  python -m scripts.seed          (add --reset to wipe first)

Demo logins (password for all: Password123!)
  admin@edupredict.dev     – Administrator
  teacher@edupredict.dev   – Teacher (CS-Y2-A, CS-Y2-B)
  teacher2@edupredict.dev  – Teacher (SE-Y1-A)
  student@edupredict.dev   – Student (linked to STU-1024)
"""
from __future__ import annotations

import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models import Assessment, AssignmentSubmission, Attendance, ClassGroup, Intervention, Student, User
from app.services.student_service import predict_student

FIRST = ["Nimal", "Kavindi", "Ashan", "Tharushi", "Ravindu", "Sachini", "Dilan", "Ishara", "Kasun", "Nethmi",
         "Arjun", "Priya", "Fathima", "Mohamed", "Senuri", "Yasiru", "Hiruni", "Chamod", "Amaya", "Janith"]
LAST = ["Perera", "Fernando", "Silva", "Jayasinghe", "Wickramasinghe", "Bandara", "Kumar", "Rajapaksha",
        "Dissanayake", "Herath", "Nazeer", "Gunawardena", "Senanayake", "Ratnayake", "Ahamed"]
PASSWORD = "Password123!"


def migrate() -> None:
    """Build or update the schema through the real migrations (alembic upgrade head)."""
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["skip_logging"] = True
    command.upgrade(cfg, "head")


def make_records(rng, engagement: float, start: date):
    """Daily attendance (30 sessions), 4 assessments, 6 assignments for one student."""
    p_attend = float(np.clip(0.83 + 0.1 * engagement, 0.35, 0.99))
    attendance = []
    for i in range(30):
        d = start + timedelta(days=i * 2)
        # disengaging students tend to drift off later in term
        p = p_attend - (0.012 * i if engagement < -0.8 else 0)
        attendance.append((d, bool(rng.random() < max(p, 0.1))))
    base = np.clip(64 + 11 * engagement + rng.normal(0, 7), 15, 97)
    slope = rng.normal(1.5 * engagement, 2.5)
    scores = [float(np.clip(base + slope * k + rng.normal(0, 4), 0, 100)) for k in range(4)]
    p_submit = float(np.clip(0.82 + 0.12 * engagement, 0.2, 1))
    submissions = [(f"Assignment {k + 1}", start + timedelta(days=10 * k + 7), bool(rng.random() < p_submit))
                   for k in range(6)]
    return attendance, scores, submissions


def seed(reset: bool = False, n_students: int = 80, seed_val: int = 7) -> None:
    if reset:
        Base.metadata.drop_all(engine)
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    migrate()
    rng = np.random.default_rng(seed_val)
    db = SessionLocal()
    if db.query(User).count():
        print("Database already has data. Run with --reset to start over.")
        return

    pw = hash_password(PASSWORD)
    admin = User(email="admin@edupredict.dev", full_name="Admin User", role="admin", hashed_password=pw)
    t1 = User(email="teacher@edupredict.dev", full_name="Dr. Malini Perera", role="teacher", hashed_password=pw)
    t2 = User(email="teacher2@edupredict.dev", full_name="Mr. Ruwan Silva", role="teacher", hashed_password=pw)
    stu_user = User(email="student@edupredict.dev", full_name="Kasun Fernando", role="student", hashed_password=pw)
    db.add_all([admin, t1, t2, stu_user])
    db.flush()
    classes = [ClassGroup(name="CS-Y2-A", academic_year="2026/27", teacher_id=t1.id),
               ClassGroup(name="CS-Y2-B", academic_year="2026/27", teacher_id=t1.id),
               ClassGroup(name="SE-Y1-A", academic_year="2026/27", teacher_id=t2.id)]
    db.add_all(classes)
    db.flush()

    start = date(2026, 9, 1)
    for i in range(n_students):
        code = f"STU-{1001 + i}"
        is_demo = code == "STU-1024"
        engagement = -1.4 if is_demo else rng.normal(0, 1)
        cg = classes[0] if is_demo else classes[i % 3]
        s = Student(
            student_code=code,
            full_name="Kasun Fernando" if is_demo else f"{rng.choice(FIRST)} {rng.choice(LAST)}",
            program="BSc Software Engineering" if cg.name.startswith("SE") else "BSc Computer Science",
            year_of_study=1 if cg.name.startswith("SE") else 2,
            previous_gpa=round(float(np.clip(2.9 + 0.45 * engagement + rng.normal(0, 0.35), 1.0, 4.0)), 2),
            class_group_id=cg.id,
            user_id=stu_user.id if is_demo else None,
        )
        db.add(s)
        db.flush()
        attendance, scores, subs = make_records(rng, engagement, start)
        db.add_all(Attendance(student_id=s.id, date=d, present=p) for d, p in attendance)
        db.add_all(Assessment(student_id=s.id, title=f"Assessment {k + 1}", score=round(sc, 1),
                              date=start + timedelta(days=14 * (k + 1))) for k, sc in enumerate(scores))
        db.add_all(AssignmentSubmission(student_id=s.id, title=t, due_date=d, submitted=sub) for t, d, sub in subs)

    db.commit()
    # Score each student as they looked at checkpoints during term, then today,
    # so every profile has a risk history (week 4 -> week 6 -> week 8 -> now).
    checkpoints = [start + timedelta(days=d) for d in (28, 42, 56)]
    scored = 0
    for s in db.query(Student).all():
        for cp in checkpoints:
            predict_student(db, s, as_of=cp)
        scored += predict_student(db, s) is not None
    # A short support history for the demo student
    demo = db.query(Student).filter_by(student_code="STU-1024").one()
    db.add_all([
        Intervention(student_id=demo.id, teacher_id=t1.id, action_type="meeting", status="completed",
                     scheduled_for=date(2026, 11, 18), notes="Check-in after three missed sessions in a row.",
                     outcome="Kasun is working weekend shifts. Agreed to flag clashes early; review in two weeks."),
        Intervention(student_id=demo.id, teacher_id=t1.id, action_type="tutoring", status="planned",
                     scheduled_for=date(2026, 12, 22), notes="Book a tutoring slot before Assessment 5 on recursion and complexity."),
    ])
    db.commit()
    print(f"Seeded 4 users, {len(classes)} classes, {n_students} students; scored {scored}.")
    print(f"Log in with teacher@edupredict.dev / {PASSWORD}")
    db.close()


if __name__ == "__main__":
    seed(reset="--reset" in sys.argv)
