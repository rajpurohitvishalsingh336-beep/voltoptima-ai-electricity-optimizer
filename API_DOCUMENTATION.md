# API Documentation — VoltOptima Backend

**Base URL (Local):** `http://localhost:8000`  
**Interactive Docs:** `GET /docs` (Swagger UI), `GET /redoc`

## Authentication
Protected endpoints use `Authorization: Bearer <token>`:
- **Authenticated User:** 3-part Supabase Auth JWT verified via `supabase.auth.get_user(token)`.
- **Demo Sandbox (when `ALLOW_DEMO_MODE=true`):** `Authorization: Bearer demo-token` resolves strictly to the isolated demo sandbox (`00000000-0000-0000-0000-000000000001`). Forged `household:<email>` or malformed tokens return `401 Unauthorized`.

---

## Endpoints Reference

### Health & Root
- `GET /` — Service welcome & documentation links.
- `GET /health` — Service health, Supabase config check, OpenAI availability (`openai_configured`, `openai_model`), and ML/DSA readiness.

### Conversational AI Assistant (`Module B`)
- `POST /api/chat` — Primary conversational assistant endpoint (`{ "query": string, "history": [{ "role", "content" }] }`).
- `POST /api/v1/chat/query` — Versioned alias for `/api/chat`.
- `GET /api/v1/chat/history` — Returns user's persisted conversation turns from `chat_history`.
- `DELETE /api/v1/chat/history` — Clears user's conversation history.

### Electricity Bills & AI Bill Intelligence (`Module C`)
- `POST /api/v1/bills/upload` — Multipart upload (`file`: PDF/PNG/JPG/JPEG <= 10 MB). Validates magic bytes, extracts text via PyMuPDF or Vision OCR, masks service number, runs math checks & APERC comparison, and returns editable extraction + AI explanation.
- `POST /api/v1/bills/confirm` — Saves verified/corrected bill, stores validation results, and executes anomaly detection.
- `POST /api/v1/bills/manual` — Manual bill creation with AP DISCOM fields.
- `PUT /api/v1/bills/{bill_id}` — Updates/corrects an existing bill.
- `GET /api/v1/bills` — Lists authenticated user's bills (newest first).
- `GET /api/v1/bills/{bill_id}/intelligence` — Returns slab-by-slab APERC audit, validation checks, and AI explanation for the specified bill.
- `DELETE /api/v1/bills/{bill_id}` — Deletes a bill owned by the user.

### Household Profile & Settings
- `GET /api/v1/household` — Returns household profile (`electricity_provider`, `sanctioned_load_kw`, `monthly_budget`, `state`, `city`, `num_members`).
- `PUT /api/v1/household` — Updates household DISCOM, sanctioned load, budget, and location.

### Appliances & Meter Reconciliation
- `GET /api/v1/appliances` — Lists registered appliances ranked by monthly kWh.
- `POST /api/v1/appliances` — Registers appliance and computes physics + duty-cycle consumption.
- `PUT /api/v1/appliances/{appliance_id}` — Updates appliance configuration.
- `DELETE /api/v1/appliances/{appliance_id}` — Deletes appliance.
- `GET /api/v1/appliances/reconciliation` — Compares latest meter kWh against total modeled appliance kWh and attributes APERC energy costs.

### ML Analyzer & Forecasting (`Module A`)
- `GET /api/v1/forecasting/predict` — Runs Random Forest Regressor (when `>= 3` bills) or transparent baseline heuristic and returns predicted kWh, APERC bill estimate, confidence bounds, and `eval_mae` / `eval_rmse` / `eval_r2`.
- `GET /api/v1/optimization/ml-analysis?include_ai=true` — Full ML & DSA execution: OLS Linear Regression, Random Forest, Isolation Forest, K-Means Clustering (`k=3`), AP Seasonal Analysis, Appliance Attribution, Merge/Heap Sort, Bounded Knapsack DP, DAG Scheduler, and AI insights narrative.

### Optimization Engine & Recommendations (`Module D`)
- `GET /api/v1/optimization/goals` — Fetches user's optimization goals & protected appliances.
- `POST /api/v1/optimization/goals` — Saves optimization goals & constraints (`optimization_goals` table).
- `POST /api/v1/optimization/generate-plans?include_ai=true` — Executes Greedy + Priority Queue DSA optimizer with APERC slabs to generate Easy, Balanced, and Maximum plans + AI prioritization.
- `GET /api/v1/recommendations` — Returns deterministic appliance & solar recommendations priced using APERC tariffs.
- `GET /api/v1/recommendations/ai-insights` — Returns AI-prioritized summary of deterministic plans.

### Simulator, Analytics, Datasets, Environmental, Community & Reports
- `POST /api/v1/simulator/simulate` — Interactive hour-reduction simulation using APERC slabs and CEA CO₂ factor.
- `GET /api/v1/analytics/overview` — Monthly chart timeline, MoM deltas, budget variance, and anomaly alerts.
- `POST /api/v1/datasets/upload-consumption` — Validates, deduplicates, and ingests historical consumption CSV.
- `POST /api/v1/datasets/upload-appliances` — Validates and ingests appliance inventory CSV.
- `GET /api/v1/environmental/impact` — Computes cumulative CO₂ avoided, trees equivalent, coal avoided, and car km avoided (CEA v19: `0.820 kg CO₂/kWh`).
- `GET /api/v1/community/stats` — Anonymized aggregated community stats via RLS view.
- `GET /api/v1/community/challenges` — Active conservation challenges.
- `POST /api/v1/community/join` — Join community via invitation code.
- `GET /api/v1/reports/summary` — Complete engineering report JSON dossier.
