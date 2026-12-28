# Deploying EduPredict AI (free, no card)

```
Browser ──> Vercel project "edupredict"      (web app)
                │  /api/*
                ▼
            Vercel project "edupredict-api"  (FastAPI as a Python function)
                │
                ▼
            Neon                              (PostgreSQL)
```

Two free accounts, neither asks for a card:

| Part | Service | Free plan |
|---|---|---|
| Database | **Neon** | No expiry. Pauses after 5 idle minutes, resumes in under a second |
| API | **Vercel** (Python runtime) | Starts on demand; the first request after a quiet spell takes a few seconds |
| Web app | **Vercel** | Hobby plan |

Time needed: about 30 minutes.

---

## Step 0. Push the project to GitHub

Vercel deploys from GitHub. If the project isn't there yet:

```bash
git init
git add .
git commit -m "EduPredict AI"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/edupredict-ai.git
git push -u origin main
```

Check on github.com that `backend/ml/artifacts/` (the trained model files) is there.

## Step 1. Create the database on Neon

1. Sign up at **neon.com**.
2. Create a project: name `edupredict`, region **AWS Asia Pacific (Singapore)**.
   When asked what else your app needs, choose **Just Postgres for now**.
3. On the dashboard, click **Connect**, turn **Connection pooling off**, and copy the string:
   ```
   postgresql://neondb_owner:AbC123...@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require
   ```
   **It contains the database password. Keep it private and never commit it.**

## Step 2. Create the tables and demo data (from your laptop, once)

Vercel functions can't run setup steps, so you fill the Neon database from your own machine.
In PowerShell:

```powershell
cd backend
.venv\Scripts\activate
$env:DATABASE_URL = "PASTE-THE-NEON-STRING-HERE"
python -m scripts.seed
Remove-Item Env:DATABASE_URL
```

You should see `Seeded 4 users, 3 classes, 80 students; scored 80.` The last line makes your
terminal go back to your local database.

> Run `python -m scripts.seed` without `--reset` here. `--reset` deletes everything first.

## Step 3. Deploy the API on Vercel

1. Sign in at **vercel.com** with GitHub.
2. **Add New** → **Project** → import `edupredict-ai`.
3. Set:
   - **Project Name:** `edupredict-api`
   - **Root Directory:** `backend`
   - **Framework Preset:** FastAPI (Vercel usually detects it; otherwise choose **Other**)
4. Open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Neon string from Step 1 |
   | `SECRET_KEY` | a long random string (see below) |

   Make a random string:
   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```
5. Click **Deploy**. The build installs the ML libraries and takes a few minutes.
6. Open `https://edupredict-api.vercel.app/api/health`. You should see `{"status":"ok"}`.

> **If Vercel gave a different address** (for example `edupredict-api-abc123.vercel.app`,
> when the name is taken), use that address in Step 4.

## Step 4. Point the web app at your API

Open `frontend/vercel.json`. If your API address isn't `https://edupredict-api.vercel.app`,
change the first `destination` to yours:

```json
"destination": "https://YOUR-API-ADDRESS.vercel.app/api/:path*"
```

Commit and push if you changed it.

## Step 5. Deploy the web app on Vercel

1. **Add New** → **Project** → import `edupredict-ai` **again** (a second project from the same repo).
2. Set:
   - **Project Name:** `edupredict`
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite (detected)
3. Click **Deploy**.
4. Open the address, for example `https://edupredict.vercel.app`.

## Step 6. Check it works

1. Open the web app and click **Teacher** under "Exploring the demo?".
2. You should land on the caseload. Open a student and the **Model card**.
3. Refresh on a student page (for example `/students/5`). It should still load.

This address is the link for your CV.

---

## Updating later

| What changed | What to do |
|---|---|
| Frontend or backend code | `git push`. Both Vercel projects redeploy automatically |
| Database tables (a new Alembic migration) | From your laptop: set `$env:DATABASE_URL` to the Neon string, run `alembic upgrade head`, then remove the variable. Push the code too |

## Things to know

- **The demo accounts are public.** Anyone with the link can sign in as admin and change data.
  That's fine for synthetic demo data. Change the demo passwords from **People** if needed.
- **Never put real student data here.** These are free demo environments.
- **Starting the demo data fresh:** from your laptop with `$env:DATABASE_URL` set to Neon,
  run `python -m scripts.seed --reset`.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| API build fails: function larger than the size limit | Extra files uploaded | Check `backend/.vercelignore` is committed |
| `/api/health` works but sign-in gives "The API hit an error" | Database empty or `DATABASE_URL` wrong | Redo Step 2; check the variable in the API project's **Settings → Environment Variables**, then **Redeploy** |
| API logs mention `No such file ... risk_model.joblib` | Model files not on GitHub | In `backend/`, run `python -m ml.train`, commit `ml/artifacts/`, push |
| Web app says "Couldn't reach the API" | Wrong address in `vercel.json` | Fix Step 4 and push |
| `python -m scripts.seed` can't connect to Neon | String copied with pooling on, or a missing part | Copy it again from **Connect** with pooling off |

## Other options

- `render.yaml` deploys on Render instead (asks for a card for verification).
- `docker compose up --build` runs everything on one machine with Docker.