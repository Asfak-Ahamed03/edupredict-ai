# Browser tests (Playwright)

End-to-end checks that drive the real app in a headless browser:
`test_teacher.py` covers 18 teacher flows, and `test_admin.py` covers 14 admin flows.

```bash
pip install playwright && python -m playwright install chromium

# 1. Fresh demo data (the tests expect the seeded state)
cd backend && python -m scripts.seed --reset && cd ..

# 2. Start both servers in two terminals
cd backend && uvicorn app.main:app --port 8000
cd frontend && npm run dev

# 3. Run one suite (re-seed between suites, because they change data)
python e2e/test_teacher.py
python e2e/test_admin.py
```

Each line printed as `PASS ...` is one verified flow.
