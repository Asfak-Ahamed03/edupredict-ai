"""API tests. Run:  pytest -q

Uses a throwaway SQLite file so your dev database is untouched.
"""
import os
import tempfile

_db = os.path.join(tempfile.mkdtemp(), "test.db")
# Set TEST_DATABASE_URL to run against PostgreSQL (CI does); otherwise a throwaway SQLite file.
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_db}")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from scripts.seed import PASSWORD, seed  # noqa: E402

seed(reset=True, n_students=30)
client = TestClient(app)


def token(email: str) -> dict:
    r = client.post("/api/auth/login", data={"username": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def admin():
    return token("admin@edupredict.dev")


@pytest.fixture(scope="module")
def teacher():
    return token("teacher@edupredict.dev")


@pytest.fixture(scope="module")
def teacher2():
    return token("teacher2@edupredict.dev")


@pytest.fixture(scope="module")
def student():
    return token("student@edupredict.dev")


def test_login_rejects_wrong_password():
    r = client.post("/api/auth/login", data={"username": "teacher@edupredict.dev", "password": "nope"})
    assert r.status_code == 401


def test_requires_auth():
    assert client.get("/api/students").status_code == 401


def test_me(teacher):
    assert client.get("/api/auth/me", headers=teacher).json()["role"] == "teacher"


def test_teacher_sees_only_own_classes(admin, teacher, teacher2):
    all_ = client.get("/api/students", headers=admin).json()
    t1 = client.get("/api/students", headers=teacher).json()
    t2 = client.get("/api/students", headers=teacher2).json()
    assert len(all_) == 30
    assert len(t1) + len(t2) == 30
    assert {s["class_name"] for s in t1} <= {"CS-Y2-A", "CS-Y2-B"}
    # teacher2 can't open teacher1's student
    other_id = t1[0]["id"]
    assert client.get(f"/api/students/{other_id}", headers=teacher2).status_code == 404


def test_student_cannot_use_staff_endpoints(student):
    assert client.get("/api/students", headers=student).status_code == 403
    me = client.get("/api/students/me", headers=student).json()
    assert me["student_code"] == "STU-1024"
    # risk scores and staff notes are never sent to students
    assert me["latest_prediction"] is None and me["risk_level"] is None and me["interventions"] == [] and me["top_factors"] == []


def test_overview_and_sorting(teacher):
    ov = client.get("/api/overview", headers=teacher).json()
    assert ov["total_students"] == ov["high_risk"] + ov["medium_risk"] + ov["low_risk"] + ov["not_assessed"]
    rows = client.get("/api/students", headers=teacher).json()
    probs = [r["risk_probability"] for r in rows]
    assert probs == sorted(probs, reverse=True)


def test_prediction_has_explanation(teacher):
    sid = client.get("/api/students?search=STU-1024", headers=teacher).json()[0]["id"]
    d = client.get(f"/api/students/{sid}", headers=teacher).json()
    p = d["latest_prediction"]
    assert p["risk_level"] == "high"
    assert len(p["factors"]) == 6
    assert p["factors"][0]["impact"] > 0 and "raised" in p["factors"][0]["text"]
    assert 0 <= p["predicted_next_score"] <= 100


def test_upload_assessments_validates_rows(teacher):
    csv = (
        "student_code,title,score,max_score,date\n"
        "STU-1024,Quiz 5,18,20,2026-11-20\n"   # ok -> 90
        "STU-9999,Quiz 5,10,20,2026-11-20\n"   # unknown student
        "STU-1024,Quiz 6,25,20,2026-11-27\n"   # score > max
    )
    r = client.post("/api/uploads/assessments", headers=teacher,
                    files={"file": ("marks.csv", csv, "text/csv")})
    rep = r.json()
    assert rep["rows_imported"] == 1 and len(rep["errors"]) == 2
    assert "Row 3" in rep["errors"][0] and "Row 4" in rep["errors"][1]


def test_upload_missing_column(teacher):
    r = client.post("/api/uploads/attendance", headers=teacher,
                    files={"file": ("a.csv", "student_code,date\nSTU-1024,2026-11-01\n", "text/csv")})
    assert r.status_code == 422


def test_run_predictions_and_history(teacher):
    r = client.post("/api/predictions/run", headers=teacher).json()
    assert r["scored"] > 0
    sid = client.get("/api/students?search=STU-1024", headers=teacher).json()[0]["id"]
    d = client.get(f"/api/students/{sid}", headers=teacher).json()
    assert len(d["risk_history"]) >= 2


def test_intervention_workflow(teacher, teacher2):
    sid = client.get("/api/students?search=STU-1024", headers=teacher).json()[0]["id"]
    r = client.post(f"/api/students/{sid}/interventions", headers=teacher,
                    json={"action_type": "meeting", "notes": "Discuss attendance", "scheduled_for": "2026-12-22"})
    assert r.status_code == 201
    iid = r.json()["id"]
    assert client.patch(f"/api/interventions/{iid}", headers=teacher2, json={"status": "completed"}).status_code == 404
    r = client.patch(f"/api/interventions/{iid}", headers=teacher,
                     json={"status": "completed", "outcome": "Agreed attendance plan"})
    assert r.json()["status"] == "completed"


def test_only_admin_creates_users(admin, teacher):
    body = {"email": "new@edupredict.dev", "full_name": "New Teacher", "password": "Password123!", "role": "teacher"}
    assert client.post("/api/auth/users", headers=teacher, json=body).status_code == 403
    assert client.post("/api/auth/users", headers=admin, json=body).status_code == 201


def test_summary_lists_top_factors(teacher):
    row = client.get("/api/students?search=STU-1024", headers=teacher).json()[0]
    assert 1 <= len(row["top_factors"]) <= 2


# ---------- admin ----------
def test_admin_routes_are_admin_only(teacher):
    for path in ["/api/admin/users", "/api/admin/classes", "/api/admin/insights"]:
        assert client.get(path, headers=teacher).status_code == 403


def test_admin_insights(admin):
    d = client.get("/api/admin/insights", headers=admin).json()
    assert d["students"] == 30
    assert d["high_with_support"] + len(d["unsupported"]) == d["high"]
    assert "STU-1024" not in [u["student_code"] for u in d["unsupported"]]  # seeded with support


def test_admin_classes_and_reassign(admin, teacher2):
    classes = client.get("/api/admin/classes", headers=admin).json()
    assert sum(c["students"] for c in classes) == 30
    users = client.get("/api/admin/users", headers=admin).json()
    t2 = next(u for u in users if u["email"] == "teacher2@edupredict.dev")
    before = len(client.get("/api/students", headers=teacher2).json())
    cls = next(c for c in classes if c["name"] == "CS-Y2-B")
    r = client.patch(f"/api/admin/classes/{cls['id']}", headers=admin, json={"teacher_id": t2["id"]})
    assert r.json()["teacher_name"] == "Mr. Ruwan Silva"
    assert len(client.get("/api/students", headers=teacher2).json()) == before + cls["students"]
    # a student account can't be made a class teacher
    stu = next(u for u in users if u["role"] == "student")
    assert client.patch(f"/api/admin/classes/{cls['id']}", headers=admin, json={"teacher_id": stu["id"]}).status_code == 422


def test_admin_create_class_and_duplicate(admin):
    r = client.post("/api/admin/classes", headers=admin, json={"name": "IT-Y3-A", "academic_year": "2026/27"})
    assert r.status_code == 201 and r.json()["students"] == 0
    assert client.post("/api/admin/classes", headers=admin, json={"name": "it-y3-a"}).status_code == 409


def test_admin_student_account_links_record(admin):
    body = {"email": "s2@edupredict.dev", "full_name": "Linked Student", "password": "Password123!",
            "role": "student", "student_code": "STU-1002"}
    r = client.post("/api/admin/users", headers=admin, json=body)
    assert r.status_code == 201 and r.json()["student_code"] == "STU-1002"
    assert client.post("/api/admin/users", headers=admin, json={**body, "email": "s3@edupredict.dev"}).status_code == 409
    tok = token("s2@edupredict.dev")
    assert client.get("/api/students/me", headers=tok).json()["student_code"] == "STU-1002"


def test_admin_deactivate_blocks_login(admin):
    users = client.get("/api/admin/users", headers=admin).json()
    me = next(u for u in users if u["role"] == "admin")
    assert client.patch(f"/api/admin/users/{me['id']}", headers=admin, json={"is_active": False}).status_code == 422
    new = next(u for u in users if u["email"] == "new@edupredict.dev")
    client.patch(f"/api/admin/users/{new['id']}", headers=admin, json={"is_active": False})
    r = client.post("/api/auth/login", data={"username": "new@edupredict.dev", "password": PASSWORD})
    assert r.status_code == 401


def test_risk_history_and_thresholds(teacher):
    sid = client.get("/api/students?search=STU-1024", headers=teacher).json()[0]["id"]
    d = client.get(f"/api/students/{sid}", headers=teacher).json()
    dates = [h["date"] for h in d["risk_history"]]
    assert len(dates) >= 4 and dates == sorted(dates)       # three term checkpoints + now
    assert set(d["thresholds"]) == {"high", "review"}
    assert client.get("/api/overview", headers=teacher).json()["thresholds"] == d["thresholds"]


def test_api_responses_are_never_cached(teacher):
    for path in ["/api/health", "/api/students", "/api/overview"]:
        assert client.get(path, headers=teacher).headers["cache-control"] == "no-store"


def test_health_db_check_reports_without_secrets():
    d = client.get("/api/health?check=db").json()
    assert d["database"] == "ok" and d["users"] >= 4
    assert client.get("/api/health").json() == {"status": "ok"}


def test_health_db_check_hides_connection_details(monkeypatch):
    from sqlalchemy import create_engine

    import app.core.database as database
    bad = create_engine("postgresql+psycopg://someone:s3cret-pass@127.0.0.1:1/nodb")
    monkeypatch.setattr(database, "engine", bad)
    d = client.get("/api/health?check=db").json()
    assert d["database"] == "error" and d["error_type"] == "OperationalError"
    assert "s3cret-pass" not in str(d)