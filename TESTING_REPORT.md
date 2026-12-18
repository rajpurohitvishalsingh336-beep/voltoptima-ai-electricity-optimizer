# Testing Report — VoltOptima

**Test Date:** 2026-12-17  
**Environment:** Windows, Python 3.14.3 (`pytest 9.1.1`), Next.js `15.5.29`, TypeScript `5.8.2`

---

## 1. Backend Automated Test Suite (`pytest -v`)

**Command Executed:**
```powershell
cd backend
$env:PYTHONPATH = "."
pytest -v
```
**Observed Outcome:** **36 passed in 35.65s** (0 failures, 0 skipped).

| Suite | Tests | Scope Covered | Status |
|---|---:|---|---|
| `tests/test_calculations.py` | 7 | APERC FY 2026-27 slabs (150 U & 450 U), bill-appliance reconciliation, consumer service number masking, math consistency checks, CEA CO₂ metrics, ML forecaster | **7/7 PASSED** |
| `tests/test_dsa_and_ml.py` | 12 | Merge Sort, Heap Sort, Greedy Optimizer, Bounded DP Knapsack, Max-Heap Priority Queue, Chained Hash Map, DAG Topological Sort, OLS Linear Regression, Random Forest Regressor, Isolation Forest, K-Means Clustering, CSV Processor, Plan Generator | **12/12 PASSED** |
| `tests/test_api_and_ai.py` | 17 | `/health` & `/`, JWT auth rejection (`household:` spoof & malformed tokens -> 401), isolated demo sandbox, multi-user JWT/RLS isolation, PII stripping (`sanitize_data`), mocked `POST /api/chat` OpenAI Responses API (`client.responses.create`), timeout/rate-limit/auth/connection error handling, empty-query validation (`422`), file upload extension/magic-byte validation & mocked Vision OCR, PDF text extraction parsing, AI bill intelligence & AI recommendations, honest ML behavior (`insufficient_data`, `eval_mae=None`), 12-month chronological holdout ML & seasonal validation, CSV missing/invalid row rejection & abnormal spike detection, CSV APERC charges persistence + environmental MoM CO₂ savings, and all core dashboard/simulator/report/household API endpoints | **17/17 PASSED** |

---

## 2. Frontend Typecheck & Production Build

**Commands Executed:**
```powershell
cd frontend
npx tsc --noEmit
npm run build
```
**Observed Outcome:**
- `npm run lint` (`tsc --noEmit`): Exited with code `0` (0 errors).
- `npm run build` (`next build`): Exited with code `0`, `✓ Compiled successfully in 23.2s`, `✓ Generating static pages (21/21)`.

---

## 3. End-to-End Local Runtime & Browser Verification (`uvicorn` + `next start`)

Executed against live local servers (`http://127.0.0.1:8000` and `http://localhost:3000`):
- **Frontend Routes (18/18 HTTP 200):** `/`, `/login`, `/register`, `/forgot-password`, `/dashboard`, `/upload`, `/bill-intelligence`, `/appliances`, `/optimization-goals`, `/predictions`, `/simulator`, `/recommendations`, `/assistant`, `/bills`, `/reports`, `/community`, `/environmental`, `/settings`.
- **Browser UI E2E Run #1 & Run #2 (Zero console errors, zero failed network requests):**
  - **PDF Bill Upload (`sample_data/sample_ap_bill.pdf`):** Identified `APEPDCL`, masked consumer number `1045****543`, extracted `250` kWh and `₹1,378.25` at `100%` confidence, saved to session.
  - **CSV Dataset Upload (`sample_data/ap_household_consumption.csv`):** Validated and persisted `12/12` monthly records (`100%` completeness, `0` duplicates removed).
  - **Verified Bug Fixes Across Live UI:**
    1. `/bills`: All 12 imported months render valid APERC Fixed, Energy, and Total `₹` amounts (`hasNaN: false`; e.g., `7/2026` shows `255 kWh | ₹65.00 | ₹1,279.50 | ₹1,590.00`).
    2. `/environmental`: Cumulative month-over-month conservation across 12 billing cycles renders `195 kWh` saved and `159.9 kg CO₂e` avoided (`7.34 Trees`, `107.25 kg` thermal coal avoided, `940.6 km` passenger vehicle offset).
    3. `/assistant`: Renders `FormattedMarkdown` (`<h3>`, `<ul>`, `<strong>`) with zero raw `###` or `**` markdown tokens (`Bill Change Analysis (APSPDCL)`).
  - **Verified Screenshots:** `docs/screenshots/dashboard_verified.png` and `docs/screenshots/assistant_verified.png`.
- **CORS Preflight (`OPTIONS /api/chat` with `Origin: http://localhost:3000`):** HTTP 200 with `Access-Control-Allow-Origin: http://localhost:3000`.
- **Backend User Journey (`Bearer demo-token`):**
  1. `GET /health` -> 200
  2. `GET /PUT /api/v1/household` -> 200
  3. `POST /api/v1/bills/upload` (real in-memory PyMuPDF PDF with `APCPDCL` & `10234567890`) -> 200 (`discom_identified: "APCPDCL"`, `masked_service_number: "1023****890"`, `units_consumed: 220.0`)
  4. `POST /api/v1/bills/confirm` -> 200
  5. `GET /api/v1/bills/{bill_id}/intelligence` -> 200
  6. `POST /api/v1/appliances` & `GET /api/v1/appliances/reconciliation` -> 200
  7. `GET /api/v1/optimization/ml-analysis?include_ai=false` (`bills_count: 5`) & `GET /api/v1/forecasting/predict` -> 200
  8. `POST /api/chat` (4 distinct household queries) & `GET /api/v1/chat/history` -> 200
  9. `GET /api/v1/recommendations`, `POST /api/v1/optimization/goals`, `POST /api/v1/optimization/generate-plans`, `POST /api/v1/simulator/simulate`, `GET /api/v1/reports/summary`, `GET /api/v1/environmental/impact`, `GET /api/v1/community/stats` -> 200
  10. Cleanup `DELETE` of test bill & appliance -> 200.

---

## 4. ML Holdout & Demo Sandbox Evaluation Observed

- **Demo Sandbox (4 bills: 190, 215, 240, 300 kWh):**
  - `ElectricityMLEngine` RF (`small_sample_in_sample`): `predicted_units = 280.9`, `mae = 10.30`, `rmse = 11.67`, `r2_score = 0.918`.
  - `OLS Linear Regression`: `slope = 35.5`, `r2_score = 0.945`, `predicted_next_month_units = 325.0`.
  - `Isolation Forest`: Flagged 1 statistical outlier (`300.0 kWh`, `+27.0%` from mean `236.2 kWh`).
- **12-Month Seasonal Series (Jan–Dec, chronological 75/25 holdout):**
  - `ElectricityMLEngine` RF (`out_of_sample_chronological_holdout`): `predicted_units = 176.6`, `mae = 36.32`, `rmse = 38.00`.
  - `MLForecaster` (`out_of_sample_chronological_holdout`, after boundary lag preservation fix): `predicted_units = 177.5`, `eval_mae = 43.05`, `eval_rmse = 45.49`.
  - `Seasonal Analysis`: Peak in `Summer (Mar-Jun)` at `311.2 kWh avg` vs `Winter (Nov-Feb)` at `173.8 kWh avg` (`79.1%` swing).
- **Insufficient Data (`< 3` bills):** Returns `is_ml_trained = False`, `eval_mae = None`, `eval_rmse = None`, `eval_r2 = None`.

---

## 5. External Live Services Not Executed Here
- Live OpenAI API calls require configuring `OPENAI_API_KEY` in `backend/.env` (unconfigured locally; tested via mocked `OpenAI.responses.create`).
- Live Supabase DB/Auth/Storage requests failed in this offline sandbox (`httpx.ConnectError: [Errno 11001] getaddrinfo failed`) and require running `003_security_and_ai_fixes.sql` in Supabase SQL Editor and testing from a networked host.
