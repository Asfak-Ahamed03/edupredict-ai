# EduPredict AI

**An explainable machine-learning early-warning system for student academic risk.**

Teachers upload attendance, assessment marks and assignment submissions. EduPredict AI
estimates which students may be at risk of dropping out, forecasts their next assessment
score, explains *why* using SHAP, and lets teachers record and track the support they give.

> Predictions are decision-support signals for staff — never judgements about students.

---

## Features (Phase 1)

| Area | What's built |
|---|---|
| **Auth & roles** | JWT login; Admin / Teacher / Student roles; teachers only see their own classes; students never see risk scores |
| **Data import** | CSV/Excel upload for students, marks, attendance, assignments, with row-level validation reports |
| **ML – classification** | Dropout risk: Logistic Regression vs Decision Tree vs Random Forest vs Gradient Boosting, chosen by 5-fold CV ROC-AUC |
| **ML – regression** | Next-score forecast: Linear Regression vs Random Forest vs Gradient Boosting, chosen by CV MAE |
| **Explainable AI** | Per-student SHAP explanations in plain language ("Attendance (53%) raised the predicted risk by 18.8 points") |
| **Interventions** | Record meetings/tutoring, mark completed with outcome, flag "I think the prediction is wrong" |
| **Caseload** | Students grouped by risk with the reasons behind each flag, a distribution strip that filters the list, class filters, `/` to search |
| **Student profile** | SHAP explanation first, record panel, score forecast chart, support-log timeline, inline intervention logging |
| **Model card** | Performance in plain language, model comparison, confusion matrix, intended use and limits |
| **Admin** | Institution overview (which flagged students still have no support), class management with live teacher reassignment, people management with linked student logins and deactivation |
| **Design system** | Documented in `DESIGN.md`: tokens, components, motion, responsive rules |
| **Audit trail** | Every prediction is stored with its model version, giving a risk history |
| **Tests** | 19 API tests covering auth, access control, uploads, predictions, interventions and admin |

## Tech stack

**Frontend:** React 19 · TypeScript · Vite · Tailwind CSS v4 · React Router · Recharts · Lucide icons · Sonner toasts · Geist font
**Backend:** Python · FastAPI · SQLAlchemy 2 · Pydantic v2 · JWT (PyJWT) · bcrypt
**ML:** scikit-learn · SHAP · pandas · NumPy
**Database:** SQLite (dev) → PostgreSQL (production)

## Project structure

```
edupredict-ai/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app
│   │   ├── models.py               # Database tables
│   │   ├── schemas.py              # API request/response shapes
│   │   ├── core/                   # config, database, security (JWT + roles)
│   │   ├── api/routes/             # auth, students, uploads
│   │   └── services/
│   │       ├── ml_service.py       # loads models, predicts, SHAP explanations
│   │       └── student_service.py  # access control, features, scoring
│   ├── ml/
│   │   ├── features.py             # feature definitions (shared by training + API)
│   │   ├── generate_synthetic_data.py
│   │   ├── train.py                # model comparison + selection
│   │   ├── uci_experiment.py       # validation on the real UCI 697 dataset
│   │   └── artifacts/              # trained models + metadata.json
│   ├── scripts/seed.py             # demo data
│   └── tests/test_api.py
├── frontend/src/
│   ├── api.ts  auth.tsx  main.tsx
│   ├── components/                 # Layout (sidebar + mobile drawer), charts, ui, feedback states
│   ├── lib/utils.ts                # formatting, risk copy, data-loading hook
│   └── pages/                      # Login, Dashboard, StudentDetail, Upload, ModelInfo, MyProgress
├── DESIGN.md                       # design system: tokens, components, motion
├── docs/ROADMAP.md
└── docker-compose.yml              # PostgreSQL for local dev
```

## Getting started

You need **Python 3.11+** and **Node 20+**.

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt     # runtime + test tools
cp .env.example .env                       # Windows: copy .env.example .env

python -m ml.generate_synthetic_data       # creates ml/data/synthetic_students.csv
python -m ml.train                         # trains + compares models -> ml/artifacts/
python -m scripts.seed --reset             # builds tables via migrations, adds demo data
uvicorn app.main:app --reload              # http://localhost:8000/docs
```

### 2. Frontend (in a second terminal)

```bash
cd frontend
npm install
npm run dev                                # http://localhost:5173
```

### 3. Log in

All demo passwords are `Password123!`

| Email | Role |
|---|---|
| teacher@edupredict.dev | Teacher (classes CS-Y2-A, CS-Y2-B) |
| teacher2@edupredict.dev | Teacher (class SE-Y1-A) |
| admin@edupredict.dev | Admin (overview, classes, people, every student) |
| student@edupredict.dev | Student (STU-1024) |

### 4. Run tests

```bash
cd backend && pytest -q          # 24 API and ML tests
cd frontend && npm test          # 16 unit tests (Vitest)
```

### Run everything with Docker

```bash
docker compose up --build        # PostgreSQL + API + web app
```

Open http://localhost:8080. The first start applies migrations and adds demo data (about a minute).

### Database migrations (Alembic)

```bash
cd backend
alembic upgrade head                              # create or update tables
alembic revision --autogenerate -m "add x"        # after changing app/models.py
```

### Deploy (free)

No card needed: Neon (PostgreSQL) and Vercel (web app and API). Step by step: `docs/DEPLOY.md`.

### Continuous integration

`.github/workflows/ci.yml` runs on every push: backend tests on PostgreSQL, a migration check,
model retraining, frontend tests and build, all browser tests, and the Docker build.

### Browser tests

See `e2e/README.md`: 32 end-to-end checks across the teacher and admin flows.

### Optional: PostgreSQL

```bash
docker compose up -d db
# then in backend/.env:
# DATABASE_URL=postgresql+psycopg://edupredict:edupredict@localhost:5432/edupredict
python -m scripts.seed --reset
```

### Optional: real-data validation (UCI dataset 697)

```bash
cd backend && python -m ml.uci_experiment
```

Downloads *Predict Students' Dropout and Academic Success* (4,424 students), compares the
same models on it, and saves results plus top SHAP features to `ml/artifacts/uci_results.json`.

## About the data (be honest about this in interviews)

The app model is trained on **synthetic data** generated to match the features the app
collects (attendance, marks, submissions, GPA, absence streaks, score trend). Public
datasets don't contain exactly these features: UCI 697 has no attendance column, for example.
So the project separates two things:

1. **App model:** synthetic data with the same features as the live system. This proves the
   engineering pipeline.
2. **Research validation:** `uci_experiment.py` runs the same method on real data. This
   shows the approach works on real student records.

## ML results (synthetic data, held-out test set)

| Task | Selected model | Result |
|---|---|---|
| Dropout risk | Logistic Regression | ROC-AUC 0.877 · recall 58% at threshold 0.5 |
| Next score | Linear Regression | MAE ±4.5 points · R² 0.88 |

Simple linear models beat Random Forest and Gradient Boosting here. That's expected:
the synthetic data has mostly linear relationships, and with only 6 features a
well-regularised linear model is hard to beat. Always start with a baseline.

## API overview

Interactive docs: `http://localhost:8000/docs`

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/login` | anyone |
| GET | `/api/auth/me` | logged in |
| POST | `/api/auth/users` | admin |
| GET | `/api/overview` | staff |
| GET | `/api/students?search=&risk=` | staff |
| GET | `/api/students/{id}` | staff (own classes) |
| GET | `/api/students/me` | student |
| POST | `/api/predictions/run` | staff |
| POST | `/api/students/{id}/interventions` | staff |
| PATCH | `/api/interventions/{id}` | staff |
| POST | `/api/uploads/{students\|assessments\|attendance\|assignments}` | staff |
| GET | `/api/ml/model-info` | staff |
| GET | `/api/admin/insights` | admin |
| GET, POST | `/api/admin/users` | admin |
| PATCH | `/api/admin/users/{id}` | admin |
| GET, POST | `/api/admin/classes` | admin |
| PATCH | `/api/admin/classes/{id}` | admin |

## Ethics & responsible use

- Risk scores are visible only to staff who teach the student, never to the student.
- Every explanation states that SHAP shows how the model decided, not what *causes* dropout.
- Teachers can record disagreement with a prediction, and those cases are kept for review.
- No automatic actions: a prediction never triggers penalties or exclusions.
- Probabilities are never shown as 0% or 100%.
- Protected characteristics (gender, ethnicity and so on) are not model inputs. Phase 3 adds a bias audit.