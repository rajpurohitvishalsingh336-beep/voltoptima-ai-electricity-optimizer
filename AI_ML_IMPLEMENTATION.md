# AI, Machine Learning & DSA Implementation — VoltOptima

## 1. OpenAI Responses API Integration (`backend/app/services/ai_service.py`)
VoltOptima uses the official OpenAI Python SDK (`openai>=2.0`) and **Responses API** (`client.responses.create`):
- **Server-Side Isolation:** `OPENAI_API_KEY` and `OPENAI_MODEL` (default `gpt-4o-mini`) live strictly in backend environment variables.
- **PII Stripping:** `OpenAIService.sanitize_data()` removes `email`, `token`, `password`, `user_id`, `phone_number`, and `raw_ocr_text`, masks `consumer_service_number` (`1023****582`), and redacts inline emails before sending prompts.
- **Timeout & Error Safety:** Configures `OPENAI_TIMEOUT_SECONDS` (default 20s) and catches `APITimeoutError`, `AuthenticationError`, `RateLimitError`, `APIConnectionError`, and `APIError`, falling back seamlessly to deterministic APERC analytics.

---

## 2. Four AI Intelligence Modules

### Module A: ML Analyzer (`ml_pipeline.py` & `ml_forecaster.py`)
1. **Random Forest Regressor**:
   - Features: `month`, `season_factor` (AP Summer/Monsoon/Winter), `lag1`, `rolling_avg_2`, `sanctioned_load`, `appliance_load`.
   - Honest evaluation: uses chronological holdout split when `>= 6` bills exist (`out_of_sample_chronological_holdout`), small-sample metrics for `3–5` bills, and transparently flags `insufficient_data` (`eval_mae=None`, `eval_r2=None`) when `< 3` bills exist—never synthesizing fake training records.
2. **Ordinary Least Squares (OLS) Linear Regression**: Fits consumption trajectory (`y = mx + c`), slope, trend direction, and `R²` (when `>= 3` samples).
3. **Isolation Forest**: Unsupervised outlier detection (`contamination=0.15`) paired with IQR (`Q3 + 1.5 * IQR`) and month-over-month spike rules.
4. **K-Means Clustering (`k=3`)**: Segments households into Low, Moderate, and High consumption cohorts against AP residential benchmarks.
5. **Seasonal Consumption Analysis**: Groups verified bills into AP **Summer (Mar–Jun)**, **Monsoon (Jul–Oct)**, and **Winter (Nov–Feb)** bands.

### Module B: AI Electricity Assistant (`energy_assistant.py`, `/api/chat`)
- Retrieves verified bills, appliance reconciliation, household settings, APERC slab breakdown, and ML forecast.
- Uses OpenAI Responses API when configured, or an 8-intent deterministic APERC fallback (covering bill increases, top consumer, reduction advice, AC consumption, next-month forecast, simulator savings, bill breakdown, and 3-bill comparison).

### Module C: AI Bill Intelligence (`bill_extractor.py`, `bills.py`)
- Validates file extensions, 10 MB size cap, and PDF/PNG/JPEG magic bytes.
- Extracts text from digital PDFs via `PyMuPDF`, and extracts structured fields from scanned PDFs/images via OpenAI Responses API Vision (returning `manual_review_required` instead of fake numbers if Vision is unconfigured).
- Verifies math consistency and compares against official APERC FY 2026-27 slabs without letting AI invent tariff rates.

### Module D: AI Optimization Engine (`optimization_engine/plan_generator.py`, `dsa_algorithms/`, `recommendations.py`)
- **Deterministic Savings Engine:** Merge Sort (`O(N log N)`), Heap Sort (`O(N log N)`), Greedy Marginal Conservation (`O(N log N)`), Bounded 0/1 Knapsack DP (`O(N × W × Choices)`), Max-Heap Priority Queue, and Kahn's DAG Topological Scheduler (`O(V + E)`).
- **Tariff-Accurate Pricing:** Every rupee saving is computed via `TariffEngine.calculate_bill()` before and after reduction, while AI explains and ranks top actions.
