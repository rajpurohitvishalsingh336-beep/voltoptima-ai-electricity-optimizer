# VoltOptima – Final-Year Project PPT, Screenshot & Viva Preparation Guide

## 1. Recommended 12-Slide Presentation (PPT) Structure

| Slide | Title | Key Content to Include |
|---:|---|---|
| 1 | Title Slide | **VoltOptima – AI Electricity Consumption Optimizer** (B.Tech CSE Major Project), Student Names, Guide Name, Department |
| 2 | Problem Statement & Motivation | Progressive telescopic tariff shock (APERC slabs jump from ₹1.90 to ₹9.75/kWh), lack of appliance-level sub-metering, LLM hallucinations in generic chatbots |
| 3 | Objectives & Scope | Authoritative APERC FY 2026-27 engine (APSPDCL/APCPDCL/APEPDCL), PDF/Image OCR with service-number masking, honest ML forecasting, DSA optimization, OpenAI Responses API assistant |
| 4 | Existing vs. Proposed System | Comparison table from `FINAL_YEAR_PROJECT_REPORT.md` (manual/flat calculators vs. telescopic + duty-cycle + RLS + grounded AI) |
| 5 | System Architecture & Tech Stack | Diagram from `SYSTEM_ARCHITECTURE.md`: Next.js 15 + React 19 + Tailwind + Recharts (Vercel), FastAPI + Scikit-learn + PyMuPDF + OpenAI SDK (Render), Supabase PostgreSQL RLS + Auth + Private Storage |
| 6 | Database Schema & Security (RLS) | ERD from `DATABASE_SCHEMA.md`, `001`–`003` migrations, JWT verification, PII redaction, private `electricity-bills` bucket |
| 7 | Module C: Bill Intelligence & APERC Engine | Upload flow -> magic-byte check -> PyMuPDF/Vision OCR -> reading math validation -> editable review -> APERC 6-slab telescopic calculation |
| 8 | Appliance Modeling & Reconciliation | Physics formula with duty cycles ($\delta = 0.40$ fridge, $0.60$ inverter AC), meter-vs-appliance variance, standby phantom load explanation |
| 9 | Module A & D: ML Analyzer & DSA Suite | Random Forest, OLS Regression, Isolation Forest, K-Means (`k=3`), AP seasonal analysis + Merge/Heap Sort, Greedy, Bounded DP Knapsack, Max-Heap PQ, Kahn's DAG |
| 10 | Module B: Grounded AI Assistant | `POST /api/chat` via OpenAI Responses API (`client.responses.create`), PII stripping (`sanitize_data`), deterministic APERC fallback |
| 11 | Testing & Evaluation Results | **34/34 backend pytest cases passed**, **21/21 Next.js routes compiled cleanly**, **18/18 live local routes HTTP 200**, E2E API journey passed |
| 12 | Conclusion & Future Scope | Summary of impact (CEA `0.820 kg CO₂/kWh`), IoT smart-plug ingestion (`appliance_measurements`), ToD tariffs, Telugu/Hindi voice support |

---

## 2. Live Demo & Screenshot Capture Checklist

Start local servers (or open deployed Vercel/Render URLs):
1. `uvicorn app.main:app --port 8000` inside `backend/`
2. `npm run start` (or `npm run dev`) inside `frontend/`
3. Open `http://localhost:3000/login` -> click **Launch AP Demo Sandbox** (or sign in with a real Supabase account).

Capture screenshots of:
1. Landing & Login page (`/`, `/login`)
2. Optimization Console Dashboard (`/dashboard`) showing KPIs, DSA plan switcher, and interactive Recharts
3. Bill Upload & OCR Verification Form (`/upload`)
4. AI Bill Intelligence & APERC Slab Table (`/bill-intelligence`)
5. Appliances & Meter Reconciliation (`/appliances`)
6. ML Analyzer & DSA Execution Suite (`/predictions`)
7. AI Energy Assistant (`/assistant`) showing grounded evidence card
8. Interactive Savings Simulator (`/simulator`) & Printable Analysis Report (`/reports`)

---

## 3. Viva Voce Q&A Preparation

1. **Q: How do you prevent the AI chatbot from hallucinating electricity rates or fake savings?**  
   *A:* All tariff math and savings are computed deterministically in `TariffEngine`, `ReconciliationService`, and `OptimizationPlanGenerator` before calling OpenAI. `OpenAIService` sends only sanitized JSON context to `client.responses.create` with strict instructions never to invent rates, and falls back to an 8-intent deterministic APERC engine if OpenAI is unavailable or times out.
2. **Q: Why use the OpenAI Responses API instead of Chat Completions?**  
   *A:* The Responses API (`client.responses.create`) is OpenAI's modern unified interface supporting both structured text Q&A and multimodal image inputs (`input_image`) for scanned bill OCR under one API surface with `instructions` and `max_output_tokens` controls.
3. **Q: How do you protect consumer privacy when using external AI?**  
   *A:* `OpenAIService.sanitize_data()` strips `email`, `token`, `password`, `user_id`, `phone_number`, and `raw_ocr_text`, masks `consumer_service_number` (`10239847582` → `1023****582`), and redacts inline emails. Uploaded bill files are stored in a private Supabase bucket (`electricity-bills`, `public=false`) scoped by `auth.uid()`.
4. **Q: What happens when a new user has only 1 or 2 electricity bills—does your ML model fake accuracy?**  
   *A:* No. Both `ElectricityMLEngine` and `MLForecaster` check sample count: for `< 3` bills they return `is_ml_trained: false`, `status: "insufficient_data"`, `eval_mae: None`, `eval_rmse: None`, `eval_r2: None`, and explain clearly that a historical/appliance baseline heuristic is shown until 3+ monthly bills are uploaded.
5. **Q: Which DSA algorithms are implemented and why?**  
   *A:* Merge Sort & Heap Sort (`O(N log N)`) rank appliances; Greedy Marginal Conservation (`O(N log N)`) shaves hours from highest kWh/hour non-essential devices while protecting refrigerators/medical devices; Bounded 0/1 Knapsack DP (`O(N × W × Choices)`) optimizes daily budget allocation; Max-Heap Priority Queue ranks recommendations; Kahn's DAG Topological Sort (`O(V + E)`) resolves prerequisite schedules and sanctioned-load conflicts.
6. **Q: How does Andhra Pradesh APERC FY 2026-27 billing work?**  
   *A:* Domestic Category I(A) uses 6 telescopic slabs (`0–30 @ ₹1.90`, `31–75 @ ₹3.00`, `76–125 @ ₹4.50`, `126–225 @ ₹6.00`, `226–400 @ ₹8.75`, `>400 @ ₹9.75`), slabbed customer charges (`₹25–₹85`), Electricity Duty (`₹0.06/kWh`), and Fuel Surcharge Adjustment (`₹0.25/kWh`).
7. **Q: How is multi-tenant database isolation enforced?**  
   *A:* Every backend request verifies a 3-part Supabase JWT via `supabase.auth.get_user(token)` and passes the JWT to PostgREST (`client.postgrest.auth(token)`), so PostgreSQL Row-Level Security (`auth.uid() = user_id`) enforces strict per-user isolation.
