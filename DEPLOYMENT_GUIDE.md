# Deployment Guide — VoltOptima (Supabase + Render + Vercel)

## 1. Database Setup (Supabase)
1. Create a new Supabase project at `https://supabase.com`.
2. Open **SQL Editor** and execute migrations in exact order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_andhra_pradesh_upgrade.sql`
   - `supabase/migrations/003_security_and_ai_fixes.sql`
3. Verify under **Authentication -> Providers** that Email/Password sign-up is enabled.
4. Verify under **Storage -> Buckets** that private bucket `electricity-bills` exists (`public = false`, 10 MB limit).
5. Copy **Project URL** and **Anon Key** from **Project Settings -> API**.

---

## 2. Backend Deployment (Render)
Repository includes `render.yaml` configured for `backend/`:
1. Connect repository on [Render](https://render.com) -> **New Blueprint** (or **New Web Service** with Root Directory `backend`).
2. Build Command: `pip install -r requirements.txt`
3. Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Health Check Path: `/health`
5. Configure Secret Environment Variables on Render:
   - `SUPABASE_URL`: `https://<your-ref>.supabase.co`
   - `SUPABASE_ANON_KEY`: `<your-supabase-anon-key>`
   - `OPENAI_API_KEY`: `<your-openai-api-key>`
   - `OPENAI_MODEL`: `gpt-4o-mini`
   - `ALLOW_DEMO_MODE`: `"true"` (or `"false"` to disable sandbox in strict production)
   - `BACKEND_CORS_ORIGINS`: `["https://your-frontend.vercel.app","http://localhost:3000"]`

---

## 3. Frontend Deployment (Vercel)
Repository includes `frontend/vercel.json`:
1. Import repository on [Vercel](https://vercel.com) and set **Root Directory** to `frontend`.
2. Framework Preset: **Next.js**.
3. Set Environment Variables on Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`: `https://<your-ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: `<your-supabase-anon-key>`
   - `NEXT_PUBLIC_BACKEND_API_URL`: `https://<your-render-service>.onrender.com/api/v1`
4. Deploy and update `BACKEND_CORS_ORIGINS` on Render (and Supabase **Redirect URLs**) to match your production Vercel domain.
