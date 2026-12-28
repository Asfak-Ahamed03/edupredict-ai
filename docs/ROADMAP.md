# Roadmap

## ✅ Phase 1 — Foundation (done)
- FastAPI backend, SQLAlchemy models, JWT auth with three roles and class-level access control
- Synthetic dataset, comparison of 4 classifiers and 3 regressors, SHAP explanations
- CSV/Excel uploads with validation
- Teacher dashboard, student profile, interventions, model insights, student view
- 12 API tests

## Phase 2 — Make it production-shaped (about 2 weeks)
- [x] **Alembic migrations** instead of `create_all`
- [x] **Admin dashboard**: support-coverage overview, classes and teacher assignment, people management
- [ ] **Threshold tuning**: choose the risk cut-off from the precision–recall curve (recall is only 58% at 0.5)
- [ ] **Probability calibration** with `CalibratedClassifierCV`, plus a reliability plot on the model page
- [ ] **Risk-trend chart** on the student page (data is already stored in `risk_history`)
- [x] **UI redesign**: caseload, profile, import, model card; see `DESIGN.md`
- [x] **Code-split the frontend**: pages load lazily, so charts are no longer in the first download
- [x] Frontend tests with Vitest + React Testing Library (16 tests)
- [ ] Refresh tokens or httpOnly cookies instead of localStorage

## Phase 3 — ML depth (about 2 weeks)
- [ ] Run `uci_experiment.py` on real data and write up the results
- [ ] **OULAD early-warning model**: predict from the first 4–6 weeks of activity only
- [ ] **Bias audit**: compare recall and false-positive rate across groups in UCI data (gender, scholarship, age)
- [ ] **Model registry**: keep each version, compare them, roll back from the admin page
- [ ] Retrain-from-app endpoint (admin), with the metrics diff shown before activating

## Phase 4 — Polish & ship (about 1 week)
- [ ] PDF student report (reportlab or WeasyPrint)
- [ ] Email notifications when a student moves into high risk
- [x] Dockerfiles + docker compose, GitHub Actions CI (backend, frontend, browser tests, Docker build)
- [x] Deploy config: Vercel (web) + Render (API, PostgreSQL); guide in `docs/DEPLOY.md`
- [ ] README screenshots, architecture diagram, 2-minute demo video

## Interview talking points
1. Why Logistic Regression beat Random Forest, and why you always start with a baseline
2. Why recall matters more than precision here (a missed at-risk student costs more)
3. Training/serving consistency: `ml/features.py` is shared by `train.py` and the API
4. SHAP shows attribution, not causation, and the UI says so
5. Why students can't see their own risk score (privacy, and avoiding self-fulfilling labels)
6. Synthetic vs real data: what each proves, and how you kept them separate