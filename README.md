# VoltOptima – AI Electricity Consumption Optimizer

> **B.Tech Computer Science & Engineering Final-Year Major Project**  
> Full-Stack AI, Machine Learning, Data Structures & APERC Tariff-Grounded Energy Intelligence Platform

---

## Key Capabilities

1. **AI Bill Intelligence & OCR (`PyMuPDF` + OpenAI Responses API Vision)**:
   - Supports PDF, PNG, JPG, and JPEG electricity bills (up to 10 MB, verified via extension + magic-byte headers).
   - Masks consumer service numbers (`10239847582` -> `1023****582`) for privacy.
   - Validates `current_reading - previous_reading == units_consumed` and itemized totals, allowing user review/correction before database commit.
2. **Authoritative APERC FY 2026-27 Telescopic Tariff Engine (`APSPDCL`, `APCPDCL`, `APEPDCL`)**:
   - Exact 6-slab Category I(A) telescopic calculation (`₹1.90` to `₹9.75/kWh`), slabbed monthly customer charges (`₹25`–`₹85`), AP electricity duty (`₹0.06/kWh`), and Fuel Surcharge Adjustment (`₹0.25/kWh`).
   - Also supports `MSEDCL`, `BESCOM`, and `Tata Power Mumbai`.
3. **ML Analyzer (`backend/app/ml_models/ml_pipeline.py` & `ml_forecaster.py`)**:
   - **Random Forest Regressor** for multivariate next-month forecasting with chronological holdout MAE, RMSE, and R² evaluation.
   - **OLS Linear Regression** for consumption trendlines.
   - **Isolation Forest** + IQR/Z-score for billing spike detection.
   - **K-Means Clustering (`k=3`)** and **AP Seasonal Analysis** (Summer, Monsoon, Winter).
   - Honest baseline fallback (`insufficient_data`) when `< 3` monthly bills exist—never fabricates accuracy metrics.
4. **AI Energy Assistant (`POST /api/chat` & `/api/v1/chat/query`)**:
   - Powered by the official **OpenAI Python SDK Responses API** (`client.responses.create`) with PII sanitization and full deterministic APERC fallback if offline or unconfigured.
5. **Appliance-to-Meter Reconciliation & DSA Optimization Engine**:
   - Custom **Merge Sort / Heap Sort**, **Greedy Marginal Conservation Optimizer**, **Bounded 0/1 Knapsack DP**, **Max-Heap Priority Queue**, and **DAG Topological Scheduler**.
   - Interactive Savings Simulator, CEA India v19 (`0.820 kg CO₂/kWh`) environmental tracker, and privacy-safe residential community platform.

---

## Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Recharts, Lucide React
- **Backend**: Python 3.14, FastAPI, Pydantic v2, OpenAI SDK (`Responses API`), Scikit-learn, Pandas, NumPy, PyMuPDF
- **Database & Auth**: Supabase PostgreSQL 16 (with Row-Level Security), Supabase Auth, Private Supabase Storage

---

## Quickstart (Local Development)

### 1. Configure Environment Variables
Copy `.env.example` values into `backend/.env` and `frontend/.env.local`. Never commit secrets.

### 2. Apply Supabase SQL Migrations
Run in your Supabase SQL Editor in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_andhra_pradesh_upgrade.sql`
3. `supabase/migrations/003_security_and_ai_fixes.sql`

### 3. Run FastAPI Backend
```powershell
cd backend
pip install -r requirements.txt
$env:PYTHONPATH = "."
uvicorn app.main:app --reload --port 8000
```
- Swagger API Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`

### 4. Run Next.js Frontend
```powershell
cd frontend
npm install
npm run dev
```
- Application URL: `http://localhost:3000`
- Use **Launch AP Demo Sandbox** on `/login` for immediate isolated APSPDCL evaluation, or sign up with a real Supabase Auth account.

---

## Documentation Index

- [PROJECT_AUDIT_REPORT.md](./PROJECT_AUDIT_REPORT.md)
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [AI_ML_IMPLEMENTATION.md](./AI_ML_IMPLEMENTATION.md)
- [TESTING_REPORT.md](./TESTING_REPORT.md)
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)
- [PROJECT_COMPLETE_DELIVERY.md](./PROJECT_COMPLETE_DELIVERY.md)
- [FINAL_YEAR_PROJECT_REPORT.md](./FINAL_YEAR_PROJECT_REPORT.md)
