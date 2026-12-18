# VOLTOPTIMA – AI ELECTRICITY CONSUMPTION OPTIMIZER
## B.Tech Computer Science and Engineering — Final Year Major Project Report

---

### ABSTRACT
Residential electricity consumers across India—and specifically in Andhra Pradesh served by **APSPDCL**, **APCPDCL**, and **APEPDCL**—frequently face unexpected bill spikes caused by progressive telescopic tariff slabs, unmonitored cooling/heating appliances, and standby phantom loads. Traditional bill calculators are passive, while generic large language models hallucinate tariff slabs and consumption figures.

**VoltOptima** is a production-oriented, full-stack web platform combining **Next.js 15 (React 19, TypeScript, Tailwind CSS, Recharts)**, **Python FastAPI**, **Supabase (PostgreSQL with Row-Level Security, Auth, Private Storage)**, **Scikit-learn Machine Learning**, **Data Structures & Algorithms (DSA)**, and the **OpenAI Responses API**. The platform extracts parameters from uploaded PDF/image bills, validates meter mathematics, audits bills against the official **APERC FY 2026-27 Category I(A)** telescopic tariff order, reconciles actual meter readings against duty-cycle-aware appliance estimates, predicts future demand using Random Forest and OLS regression, detects billing anomalies with Isolation Forest and IQR statistics, generates multi-tier DSA savings plans, and provides a PII-safe grounded AI Energy Assistant.

---

### 1. PROBLEM STATEMENT
1. **Progressive Telescopic Tariff Shock:** Moving from 220 units (₹6.00/kWh) to 300 units (₹8.75/kWh) sharply increases marginal electricity costs, yet consumers lack slab-level visibility until the bill arrives.
2. **Appliance-to-Meter Discrepancy:** Without smart sub-meters, households cannot tell how much each appliance contributes or why their estimated usage differs from the utility meter (standby phantom loads, seasonal compressor duty cycles).
3. **LLM Hallucinations & Data Privacy Risks:** Unconstrained AI chatbots invent utility rates, fabricate consumption predictions when historical bills are missing, and risk leaking consumer service numbers or personal identifiers.

---

### 2. OBJECTIVES
- Implement an authoritative, deterministic **APERC FY 2026-27** tariff calculation engine for **APSPDCL**, **APCPDCL**, and **APEPDCL**.
- Provide PDF and image bill extraction (`PyMuPDF` + OpenAI Responses API Vision OCR) with consumer service number masking and interactive user review/correction.
- Reconcile actual meter readings with duty-cycle-adjusted appliance inventories.
- Build an honest **ML Analyzer** (`RandomForestRegressor`, `LinearRegression`, `IsolationForest`, `KMeans`, AP seasonal analysis) that reports real MAE/RMSE/R² and clearly flags insufficient data (`< 3` bills).
- Integrate **DSA optimization algorithms** (Merge/Heap Sort, Greedy, Bounded DP Knapsack, Priority Queue, DAG Topological Sort) for comfort-preserving Easy/Balanced/Maximum savings plans.
- Integrate the **OpenAI Responses API** (`client.responses.create`) server-side with PII stripping and deterministic fallback for conversational Q&A, bill explanations, and optimization prioritization.
- Enforce multi-tenant database and storage isolation via **Supabase Auth**, **JWT verification**, and **Row-Level Security (RLS)**.

---

### 3. EXISTING SYSTEM VS. PROPOSED SYSTEM

| Aspect | Existing Systems | Proposed System (VoltOptima) |
|---|---|---|
| Tariff Calculation | Manual calculators or flat per-unit approximations | Exact APERC FY 2026-27 6-slab telescopic calculation + customer charges + duty + FAC |
| Bill Analysis | Manual entry; no meter validation | PDF/Image OCR + reading consistency checks + AI explanation |
| Appliance Accounting | Simple wattage multiplication (ignores compressor cycling) | Physics + duty-cycle modeling + meter-to-appliance reconciliation |
| Forecasting | Static averages or fabricated AI estimates | Scikit-learn Random Forest & OLS with real holdout metrics & baseline fallback |
| AI Advisory | Generic LLM advice prone to hallucinations | OpenAI Responses API strictly grounded on verified user DB records + PII redaction |
| Security | Shared/unverified demo logins | Verified Supabase JWT + RLS + private bill storage bucket |

---

### 4. LITERATURE REVIEW
1. **Residential Load Disaggregation & Duty-Cycle Modeling:** Prior NILM (Non-Intrusive Load Monitoring) studies highlight that compressor-based appliances (refrigerators ~40% duty cycle, inverter ACs ~60–70% duty factor) deviate substantially from nameplate wattage if duty cycling is ignored.
2. **Tree-Based Energy Forecasting:** Ensemble methods such as `RandomForestRegressor` outperform single linear models on non-linear residential demand influenced by lagged consumption and seasonal temperature shifts.
3. **Unsupervised Billing Anomaly Detection:** Combining `IsolationForest` with Interquartile Range (`Q3 + 1.5 × IQR`) fences captures both multivariate cost/unit outliers and sudden month-over-month surges.
4. **Grounded Tool-Assisted AI Systems:** Separating deterministic computation (tariff math, optimization solvers) from LLM natural-language synthesis eliminates arithmetic hallucination while retaining clear user explanations.

---

### 5. SYSTEM ARCHITECTURE & DFD
Detailed Mermaid diagrams—including High-Level Architecture, Context DFD (Level 0), Bill Intelligence & Optimization DFD (Level 1), UML Class Diagram, and Assistant Sequence Diagram—are documented in [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md).

---

### 6. METHODOLOGY & MATHEMATICAL FORMULATIONS

#### 6.1 Appliance Consumption Modeling
$$E_{\text{monthly}} = \frac{P_{\text{rated}} \times H_{\text{daily}} \times Q \times D_{\text{month}} \times \delta}{1000} \quad (\text{kWh})$$
Where $\delta \in (0, 1]$ represents the duty cycle (further reduced by 15% when `is_inverter = true` and $\delta > 0.50$).

#### 6.2 APERC FY 2026-27 Telescopic Tariff Formula
For billed units $U$:
$$\text{Energy Charges} = \sum_{k=1}^{6} \min\left(\max(0, U - a_k), b_k - a_k\right) \times r_k$$
With slab rates $r = [₹1.90, ₹3.00, ₹4.50, ₹6.00, ₹8.75, ₹9.75]$, slabbed monthly customer charge ($₹25$ to $₹85$), Electricity Duty ($U \times ₹0.06$), and Fuel Surcharge Adjustment ($U \times ₹0.25$).

#### 6.3 Appliance-to-Meter Reconciliation
$$\Delta_{\text{unallocated}} = U_{\text{meter}} - \sum_{i=1}^{N} E_i$$
Each appliance's attributed variable cost is $\text{Energy Charges} \times \frac{E_i}{\max(\sum E_j, 1)}$.

#### 6.4 Carbon Avoidance (CEA India Baseline v19)
$$\text{CO}_2\text{ Avoided (kg)} = \text{kWh}_{\text{saved}} \times 0.820, \qquad \text{Trees Equivalent} = \frac{\text{CO}_2\text{ Avoided}}{21.77}$$

---

### 7. DATABASE DESIGN
VoltOptima uses 21 PostgreSQL tables and 1 privacy-safe community view across three incremental migrations (`001_initial_schema.sql`, `002_andhra_pradesh_upgrade.sql`, `003_security_and_ai_fixes.sql`), enforcing PostgreSQL Row-Level Security and private `electricity-bills` object storage. See [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).

---

### 8. ML ALGORITHMS & AI INTEGRATION
- **ML Analyzer (`backend/app/ml_models/ml_pipeline.py` & `ml_forecaster.py`):** Random Forest Regressor, OLS Linear Regression, Isolation Forest, K-Means (`k=3`), AP Seasonal Analysis.
- **DSA Engine (`backend/app/dsa_algorithms/`):** Merge Sort (`O(N log N)`), Heap Sort (`O(N log N)`), Greedy Marginal Conservation (`O(N log N)`), Bounded DP Knapsack (`O(N × W × Choices)`), Max-Heap Priority Queue, and Kahn's DAG Scheduler (`O(V + E)`).
- **OpenAI Responses API (`backend/app/services/ai_service.py`):** Server-side `client.responses.create` with PII removal, configurable `OPENAI_MODEL`, strict timeouts, Vision OCR for bill images/scanned PDFs, and deterministic fallback. See [AI_ML_IMPLEMENTATION.md](./AI_ML_IMPLEMENTATION.md).

---

### 9. RESULTS & EVALUATION
- **Automated Backend Suite (`pytest -v`):** **36/36 tests PASSED** in `35.65s` covering APERC telescopic tariff math (`150 U = ₹668.50`, `450 U` energy charges = `₹3035.75`), reconciliation, service number masking (`10234567890 -> 1023****890`), all 6 DSA modules, Scikit-learn ML models, honest insufficient-data handling, CSV edge-case & APERC charge validation, JWT spoofing rejection (`401`), file magic-byte validation, mocked OpenAI Responses API chat (`POST /api/chat`), and mocked Vision OCR (`POST /api/v1/bills/upload`).
- **Frontend Production Build (`npm run lint` & `npm run build`):** **0 TypeScript errors**; **21/21 Next.js App Router pages** compiled cleanly.
- **Live Localhost E2E & Sample Data (`sample_data/`):** Verified end-to-end with `sample_ap_bill.pdf` and 12-month `ap_household_consumption.csv` across all 14 dashboard routes with zero console or network errors.

---

### 10. CAPTURED VERIFICATION SCREENSHOTS
Verified UI screenshots captured from the running production build (`http://localhost:3000`):
1. Dashboard Overview & Multi-Tier Optimization Console: [`docs/screenshots/dashboard_verified.png`](./docs/screenshots/dashboard_verified.png)
2. Grounded AI Energy Assistant (`/assistant`): [`docs/screenshots/assistant_verified.png`](./docs/screenshots/assistant_verified.png)

Additional demo views (for final printed viva slides, optional):
- Bill Upload & OCR Verification Form (`/upload` & `/bill-intelligence`)
- Appliances Inventory & Meter Reconciliation (`/appliances`)
- ML Analyzer & DSA Suite (`/predictions`)
- Interactive Savings Simulator (`/simulator`) & Printable Report (`/reports`)

---

### 11. FUTURE SCOPE
- Direct smart-plug / IoT telemetry ingestion into the existing `public.appliance_measurements` schema via MQTT/WebSockets.
- Real-time Time-of-Day (ToD) tariff scheduling for smart EV chargers and water heaters.
- Multi-language Telugu & Hindi conversational assistance for wider Andhra Pradesh adoption.

---

### 12. CONCLUSION
VoltOptima demonstrates how deterministic tariff engineering, classical Data Structures & Algorithms, honest Scikit-learn Machine Learning, and guarded OpenAI Responses API explanations combine into a reliable, privacy-respecting energy optimization platform tailored for Indian households.

---

### 13. REFERENCES
1. Andhra Pradesh Electricity Regulatory Commission (APERC) — *Retail Supply Tariff Order FY 2026-27 (Category I Domestic Telescopic)*.
2. Central Electricity Authority (CEA), Ministry of Power, Government of India — *CO₂ Baseline Database for the Indian Power Sector, Version 19 (2024)*.
3. Pedregosa et al., *Scikit-learn: Machine Learning in Python*, JMLR 12, pp. 2825–2830.
4. OpenAI Platform Documentation — *Responses API & Official Python SDK*.
5. Supabase Documentation — *PostgreSQL Row-Level Security & Storage Policies*.
6. Next.js 15 & FastAPI Official Documentation.
