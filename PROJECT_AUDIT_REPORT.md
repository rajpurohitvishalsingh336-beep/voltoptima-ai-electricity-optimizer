# VoltOptima – AI Electricity Consumption Optimizer
## Complete Project Audit Report

**Audit Date:** 2026-12-17  
**Project Root:** `C:\Users\rpvis\.gemini\antigravity\scratch\ai-electricity-optimizer`  
**Stack:** Next.js 15 (React 19, TypeScript, Tailwind CSS, Recharts) + FastAPI (Python 3.14, Pydantic, Scikit-learn, Pandas, NumPy, PyMuPDF) + Supabase (PostgreSQL, Auth, Storage)

---

## 1. Executive Summary

VoltOptima has a substantial full-stack codebase already implemented across backend FastAPI routes, ML/DSA engines, APERC FY 2026-27 tariff calculations, Supabase SQL migrations, and 14 frontend dashboard pages. However, the project is **not yet production-ready or cleanly buildable** due to TypeScript compilation errors introduced after the initial build, missing OpenAI Responses API integration, hardcoded/simulated fallbacks in several modules, schema/endpoint mismatches between backend and Supabase, and several authentication/authorization security gaps.

---

## 2. Completed Modules (Verified Working)

1. **APERC FY 2026-27 Telescopic Tariff Engine** (`backend/app/services/tariff_engine.py`)
   - Implements Category I(A) Domestic Telescopic slabs for **APSPDCL, APCPDCL, APEPDCL** (0–30 @ ₹1.90, 31–75 @ ₹3.00, 76–125 @ ₹4.50, 126–225 @ ₹6.00, 226–400 @ ₹8.75, >400 @ ₹9.75), slabbed monthly customer charges (₹25–₹85), AP electricity duty (₹0.06/kWh), and fuel adjustment charge (₹0.25/kWh), plus MSEDCL, BESCOM, Tata Power Mumbai presets.
   - Proportional appliance cost attribution (`attribute_appliance_costs`).
2. **Appliance-to-Meter Reconciliation** (`backend/app/services/reconciliation_service.py`)
   - Compares actual meter units against modeled appliance kWh, computes unallocated variance and cost, and explains standby phantom load / unregistered appliances / duty cycle differences.
3. **DSA Algorithms Suite** (`backend/app/dsa_algorithms/`)
   - Merge Sort & Heap Sort (`sorting.py`), Greedy Marginal Conservation Optimizer (`greedy_optimizer.py`), 0/1 Knapsack DP Scheduler (`dynamic_programming.py`), Max-Heap Priority Queue (`priority_queue.py`), Custom Chained Hash Map (`hash_map.py`), and DAG Topological Scheduler with peak load conflict checks (`graph_scheduler.py`).
4. **Optimization Plan Generator** (`backend/app/optimization_engine/plan_generator.py`)
   - Produces Easy, Balanced, and Maximum plans with APERC-accurate bill savings and CO2 reduction.
5. **CSV Dataset Processor** (`backend/app/dataset_processing/csv_processor.py`)
   - Validates consumption and appliance CSV uploads, deduplicates `(bill_year, bill_month)`, quarantines invalid rows, and reports completeness metrics.
6. **CEA India Environmental Calculator** (`backend/app/services/environmental_calculator.py`)
   - Uses CEA India Baseline v19 (`0.820 kg CO2/kWh`) and tree absorption (`21.77 kg CO2/year`).
7. **Existing Automated Backend Tests** (`backend/tests/test_calculations.py`, `backend/tests/test_dsa_and_ml.py`)
   - All **19/19 existing pytest cases pass** as of audit time.

---

## 3. Incomplete Modules & Integration Gaps

1. **Image Bill OCR (`backend/app/api/bills.py:37-40`, `backend/app/services/bill_extractor.py`)**
   - PDF text extraction works via PyMuPDF (`pymupdf`), **but** PNG/JPG/JPEG uploads fall back to a hardcoded simulated text string (`"APSPDCL LT Category I(A) Domestic Service No 10234567890 Units Consumed 280 Total Payable 2150..."`). `pytesseract` is not installed, and OpenAI Vision OCR is not integrated.
   - Uploaded bill files are not saved into private Supabase Storage (`bill_file_url` remains unset).
2. **AI Service & OpenAI Responses API (`backend/app/services/energy_assistant.py`, `backend/app/api/chat.py`)**
   - Uses legacy `client.chat.completions.create` instead of the OpenAI **Responses API** (`client.responses.create`).
   - No centralized `backend/app/services/ai_service.py` with timeout handling, structured output/input validation, PII redaction (e.g., masking consumer service numbers before sending context), or reusable explainers for ML Analyzer, Bill Intelligence, and Optimization Recommendations.
   - `chat.py` reads/writes table `"chat_messages"`, whereas `001_initial_schema.sql:239` defines table `"chat_history"` (schema mismatch causes Supabase persistence to fail silently!).
   - Endpoint is `/api/v1/chat/query` only; `POST /api/chat` is missing.
3. **ML Analyzer & Forecasting Honesty (`backend/app/ml_models/ml_pipeline.py`, `backend/app/services/ml_forecaster.py`)**
   - `ml_pipeline.py:116-128` generates **synthetic noisy data** (`np.random.normal(0, 10)`) when `< 3` bills exist and returns `"status": "trained"` with a **fabricated `r2 = 0.92`** (`L146`) when `len(y_test) <= 2`.
   - `ml_forecaster.py:89-92` computes in-sample training error only (no out-of-sample / time-series split or R² score) and hardcodes `provider_name="APSPDCL"` in `forecasting.py:48` instead of reading the user's household profile.
   - Seasonal analysis is minimal (`season_factor` only, no structured seasonal breakdown endpoint/summary).
4. **Supabase Persistence vs. In-Memory Fallback (`optimization.py`, `datasets.py`, `reports.py`, `community.py`)**
   - `optimization.py` and `reports.py` read **only** from `storage_fallback` (ignoring Supabase), and `USER_GOALS_CACHE` is in-memory only.
   - `datasets.py` writes CSV rows only to `storage_fallback` without persisting to Supabase or validating max file size.
   - `community.py` returns hardcoded static challenges/stats (`"Powai, Mumbai"`, `64` households) and `POST /join` does not persist to `communities` / `community_members`.
   - `settings/page.tsx` only writes to `localStorage` and never syncs household settings (`electricity_provider`, `sanctioned_load_kw`, `monthly_budget`, `state`, `city`) to Supabase/backend.
5. **Frontend Navigation & Unlinked Routes (`frontend/src/components/sidebar.tsx`)**
   - Three existing routes—`/assistant`, `/bill-intelligence`, and `/community`—are **unlinked** in `sidebar.tsx`.
   - Multiple frontend pages (`dashboard/page.tsx`, `predictions/page.tsx`, `reports/page.tsx`, `upload/page.tsx`, `community/page.tsx`, `bill-intelligence/page.tsx`) contain hardcoded demo fallback numbers (e.g., `2006.75`, `r2=0.945`, fake SHA256 hash, hardcoded `"November 2026"`, `"MSEDCL"` greeting) instead of clean loading/error/empty states backed by real API data.
   - No toast notification system and broken mobile sidebar layout (`ml-64` without responsive drawer/breakpoint).
6. **Unused Empty Packages (`backend/app/`)**
   - Empty directories with 0-byte `__init__.py`: `appliance_management`, `bill_extraction`, `consumption_calculator`, `report_generation`, `tariff_engine` (real code lives in `app/services/`).

---

## 4. Existing Bugs

1. **TypeScript Error 1 (Build Blocker):** `frontend/src/app/(dashboard)/appliances/page.tsx:35` exports `ALL_16_APPLIANCES`, which violates Next.js 15 App Router `page.tsx` export constraints (`TS2344`).
2. **TypeScript Error 2 (Build & Runtime Crash):** `frontend/src/app/(dashboard)/dashboard/page.tsx:260` references undefined `totalAppLoadKWh.toFixed(1)` instead of `totalAppKWh` (line 127) — causes `TS2552` and a runtime `ReferenceError`.
3. **Chat Table Mismatch:** `backend/app/api/chat.py:69,75,95` queries `chat_messages`, which does not exist in `001_initial_schema.sql` (`chat_history` is the actual table).
4. **Appliance Category Schema Mismatch:** `001_initial_schema.sql:143-147` restricts `appliances.category` via CHECK constraint to `('air_conditioner', 'refrigerator', 'ceiling_fan', 'television', 'washing_machine', 'water_heater', 'led_lights', 'computer', 'water_pump', 'microwave', 'ev_charger', 'other')`, rejecting categories used in UI/schemas (`lighting`, `laptop`, `electric_iron`, `kitchen`).
5. **Upload vs. Bills Field Mismatch:** `upload/page.tsx:64,72` reads `data.billing_month` and `data.electricity_duty` (which don't exist in `BillExtractor.parse_bill_text` output, causing fallback to hardcoded values), whereas `bills/page.tsx:88` reads `extracted.taxes` instead of `extracted.electricity_duty`.
6. **Settings State Not Persisted:** `settings/page.tsx:21-22,45-53` never loads or saves `sanctionedLoad` and `budget`.
7. **Forgot-Password Always Reports Success:** `forgot-password/page.tsx:25-38` displays `successMsg` even when Supabase returns an error.
8. **Community Aggregated View Cartesian Bug:** `001_initial_schema.sql:453-465` joins `electricity_bills` and `environmental_impact_records` simultaneously in `community_aggregated_stats`, inflating `SUM(b.units_consumed)` when multiple records exist.
9. **RLS Self-Referencing Policy Risk:** `001_initial_schema.sql:421-426` queries `public.community_members` inside a `SELECT` RLS policy on `public.community_members`, risking infinite recursion in PostgreSQL.

---

## 5. AI Integration Requirements

1. **Centralized `backend/app/services/ai_service.py` using Official OpenAI SDK (`openai>=2.0`) & Responses API (`client.responses.create`)**:
   - Configurable model via `OPENAI_MODEL` (default e.g. `gpt-4o-mini`), `OPENAI_TIMEOUT_SECONDS`, and `OPENAI_API_KEY` solely in backend environment variables.
   - Strict input/output validation, graceful timeout/API error fallback, and PII stripping (never send raw consumer service numbers, emails, or auth tokens to OpenAI).
2. **Four AI Intelligence Modules**:
   - **Module A (ML Analyzer):** Honest scikit-learn `RandomForestRegressor`, `LinearRegression`, `IsolationForest`, `KMeans`, real MAE/RMSE/R² (with `None` / transparent baseline messaging when `< 3` or `< 4` samples exist), seasonal analysis, and optional AI narrative explanation.
   - **Module B (AI Electricity Assistant):** `POST /api/chat` (plus `/api/v1/chat/query` compatibility), backed by `chat_history` table, conversation history, real user bills/appliances/household/forecast context, and deterministic APERC fallback if OpenAI is unavailable/unconfigured.
   - **Module C (AI Bill Intelligence):** Real PDF + Image OCR (PyMuPDF + OpenAI Vision fallback for JPG/PNG when key configured, plus clear manual/review message when OCR unavailable — no fake hardcoded bill text!), consumer service number masking, review/correction workflow, APERC tariff comparison, and AI explanation of charges without inventing tariff rates.
   - **Module D (AI Optimization Engine):** Deterministic DSA + APERC savings estimates paired with AI explanation and prioritization (`POST /api/v1/optimization/ai-insights` or integrated into `/optimization/generate-plans` & `/recommendations`).

---

## 6. Security Issues

1. **Critical — Unauthenticated Identity Spoofing in `backend/app/core/supabase_client.py:51-79`:**
   - `get_current_user` trusts arbitrary `Authorization: Bearer household:<email>` tokens and `X-Consumer-Email` headers without cryptographic verification, allowing any caller to impersonate any user's deterministic UUID!
   - Furthermore, completely unauthenticated requests silently fall back to `"demo.consumer@electricity-ai.org"`. We must verify real Supabase JWTs via `client.auth.get_user(token)` for authenticated routes and isolate explicit opt-in demo mode strictly to demo endpoints/demo token without allowing arbitrary email spoofing.
2. **High — Plaintext Passwords & Bypassed Auth in `frontend/src/lib/auth-service.ts` & `(auth)/login|register`:**
   - `auth-service.ts:84,147` stores plaintext passwords in `localStorage`, ignores Supabase Auth errors, and creates fake `household:<email>` sessions for unverified emails.
   - `(dashboard)/layout.tsx:35-45` relies purely on `localStorage` flags that can be bypassed.
3. **High — Missing File Upload Size & Content-Type Validation:**
   - `bills.py` and `datasets.py` do not check file byte size (risk of OOM DoS) or verify magic bytes / MIME types beyond filename suffix.
4. **Medium — Exception Detail Leakage:**
   - `main.py:71-76` global exception handler returns `str(exc)` directly to clients in HTTP 500 responses.
5. **Medium — Missing Private Bill Storage Bucket & Policies:**
   - No private Supabase Storage bucket (`electricity-bills`) or user-scoped storage RLS policies exist in migrations.

---

## 7. Build & Deployment Issues

1. **Frontend Build Blocked:** `npx tsc --noEmit` fails with the 2 TypeScript errors noted above (`appliances/page.tsx:35` and `dashboard/page.tsx:260`).
2. **Missing `backend/requirements.txt` & `.env.example`:** No `requirements.txt` exists for Render deployment, and no `.env.example` exists for backend or frontend.
3. **Missing `frontend/next.config.ts` / Render & Vercel Production Config:** CORS origins in `backend/app/core/config.py` only list localhost + one hardcoded Vercel URL without configurable `CORS_ORIGINS` env support; `Procfile` / `render.yaml` / `vercel.json` / deployment docs are missing.
4. **Supabase Migration Gaps:** `003_security_and_ai_fixes.sql` needed to fix `appliances.category` check constraint, `community_aggregated_stats` Cartesian join, `community_members` RLS recursion, `optimization_goals` persistence table, and private storage bucket policies.

---

## 8. Post-Audit Remediation Status (2026-12-17)

All critical and high-priority items identified in Sections 3–7 have been resolved:
- **TypeScript & Build Errors Fixed:** Removed unsupported `export` on `ALL_16_APPLIANCES` in `appliances/page.tsx`, fixed `totalAppLoadKWh` -> `totalAppKWh` in `dashboard/page.tsx`, added `frontend/next.config.ts`, and verified `npx tsc --noEmit` + `npm run build` (`21/21` routes pass).
- **Security Hardened:** Removed `household:<email>` / `X-Consumer-Email` spoofing in `supabase_client.py`, removed plaintext `localStorage` passwords in `auth-service.ts`, removed hardcoded Supabase JWT keys from `config.py` and `frontend/src/lib/supabase/client.ts`, added magic-byte & 10 MB upload guardrails, sanitized global 500 error responses, and created migration `003_security_and_ai_fixes.sql`.
- **OpenAI Responses API Integrated:** Added `backend/app/services/ai_service.py` using `client.responses.create` with PII stripping, timeouts, Vision OCR, and deterministic APERC fallback across Chat (`POST /api/chat`), Bill Intelligence, ML Analyzer, and Optimization Engine.
- **Verification:** `pytest -v` passes **30/30** tests (`test_calculations.py`, `test_dsa_and_ml.py`, `test_api_and_ai.py`).
