# VoltOptima – AI Electricity Consumption Optimizer
## Project Complete Delivery Summary

**B.Tech Computer Science & Engineering Final-Year Major Project**

---

## 1. Delivered Capabilities

1. **AI Bill Intelligence & OCR (`PyMuPDF` + OpenAI Responses API Vision)**
   - Upload PDF, PNG, JPG, or JPEG bills (max 10 MB, validated via extension + file signature magic bytes).
   - Automatic DISCOM identification (`APSPDCL`, `APCPDCL`, `APEPDCL`, `MSEDCL`, `BESCOM`), consumer service number masking (`1023****582`), mathematical validation (`current_reading - previous_reading == units_consumed`), editable review/correction UI, private Supabase Storage upload, and AI component explanation.
2. **Authoritative APERC FY 2026-27 Telescopic Tariff Engine**
   - Implements Category I(A) Domestic Telescopic slabs (`0–30`: ₹1.90, `31–75`: ₹3.00, `76–125`: ₹4.50, `126–225`: ₹6.00, `226–400`: ₹8.75, `>400`: ₹9.75), slabbed customer charges (`₹25–₹85`), AP electricity duty (`₹0.06/kWh`), and FAC (`₹0.25/kWh`).
   - AI never invents tariff rates—all pricing and savings are computed deterministically by `TariffEngine`.
3. **OpenAI Responses API Integration (`backend/app/services/ai_service.py`)**
   - Uses official OpenAI Python SDK (`client.responses.create`), backend-only API key & model config, PII stripping before outbound calls, timeout handling, and APERC deterministic fallbacks.
4. **ML Analyzer & Forecasting (`backend/app/ml_models/ml_pipeline.py` & `ml_forecaster.py`)**
   - Random Forest Regressor, OLS Linear Regression, Isolation Forest, K-Means Clustering (`k=3`), AP Seasonal Analysis (Summer/Monsoon/Winter), and tariff-attributed appliance ranking.
   - Transparently reports `insufficient_data` and `None` metrics when `< 3` monthly bills exist rather than fabricating data.
5. **Conversational AI Energy Assistant (`POST /api/chat` & `/api/v1/chat/query`)**
   - Persists conversation history in `chat_history` and grounds responses on live bills, appliances, reconciliation, and ML forecast.
6. **DSA Optimization Engine & Full-Stack Frontend**
   - Merge Sort, Heap Sort, Greedy Marginal Conservation Optimizer, Bounded Knapsack DP, Max-Heap Priority Queue, and Kahn's DAG Topological Scheduler.
   - Responsive Next.js 15 + React 19 UI with all 14 dashboard routes linked in sidebar navigation, loading/error/empty states, and toast notifications.

---

## 2. Verification Summary
- **Backend (`pytest -v`):** **36/36 passed** (`35.65s`).
- **Frontend (`npm run lint` & `npm run build`):** **0 TypeScript errors**, **21/21 static routes compiled cleanly**.
- **Localhost Browser E2E & Sample Data (`sample_data/`):** Verified PDF OCR (`sample_ap_bill.pdf`) and 12-month CSV upload (`ap_household_consumption.csv`) with live screenshots saved in `docs/screenshots/dashboard_verified.png` and `docs/screenshots/assistant_verified.png`.
- **Deployment Ready:** Includes `.env.example`, `backend/requirements.txt`, `render.yaml`, `frontend/vercel.json`, `COMPLETE_SUPABASE_SCHEMA.sql`, and Supabase migrations `001`, `002`, and `003`.

---

## 3. Running Locally

### Backend
```powershell
cd backend
pip install -r requirements.txt
$env:PYTHONPATH = "."
uvicorn app.main:app --reload --port 8000
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.
