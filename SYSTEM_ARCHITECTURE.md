# System Architecture — VoltOptima

## 1. High-Level Architecture

VoltOptima uses a decoupled 3-tier architecture separating presentation (Next.js 15 on Vercel), deterministic & ML/AI compute (FastAPI on Render), and persistent multi-tenant storage (Supabase PostgreSQL + Auth + Storage).

```mermaid
flowchart TD
    User["Consumer / Household Member"] -->|HTTPS| Frontend["Next.js 15 App Router (React 19 + Tailwind + Recharts)"]
    Frontend -->|Supabase Auth SDK| SupaAuth["Supabase GoTrue Auth (JWT)"]
    Frontend -->|REST + Bearer JWT| Backend["FastAPI Core API (Python 3.14)"]

    subgraph BackendCore["FastAPI Services & Engines"]
        AuthGuard["JWT Verifier + Demo Sandbox Isolation"]
        Tariff["APERC FY 2026-27 Tariff Engine"]
        OCR["Bill Extractor (PyMuPDF + OpenAI Vision)"]
        ML["ML Analyzer (RF, OLS, IsolationForest, KMeans)"]
        DSA["DSA Suite (Merge/Heap, Greedy, DP, PQ, DAG)"]
        AISvc["OpenAI Responses API Service (PII Stripped)"]
    end

    Backend --> AuthGuard
    AuthGuard --> Tariff
    AuthGuard --> OCR
    AuthGuard --> ML
    AuthGuard --> DSA
    AuthGuard --> AISvc

    Backend -->|PostgREST + User JWT (RLS)| SupaDB["Supabase PostgreSQL 16"]
    Backend -->|Private Bucket| SupaStorage["Supabase Storage (electricity-bills)"]
    AISvc -->|HTTPS (Responses API)| OpenAI["OpenAI API"]
```

---

## 2. Data Flow Diagrams (DFD)

### Level 0 Context Diagram
```mermaid
flowchart LR
    Consumer["Consumer"] -->|Bills, Appliances, Queries, Settings| VoltOptima["VoltOptima System"]
    VoltOptima -->|APERC Audits, ML Forecasts, Optimization Plans, AI Answers| Consumer
    VoltOptima <-->|RLS Queries & Private Files| Supabase["Supabase DB & Storage"]
    VoltOptima <-->|Sanitized Context / Bill Image| OpenAI["OpenAI Responses API"]
```

### Level 1 Bill Intelligence & Optimization Data Flow
```mermaid
flowchart TD
    Upload["1.0 Bill Upload & Magic-Byte Validation"] --> Extract["2.0 PyMuPDF / Vision OCR"]
    Extract --> Mask["3.0 Service No Masking & Math Check"]
    Mask --> Review["4.0 User Review & Correction"]
    Review --> DBStore["5.0 Save to electricity_bills + Private Storage"]
    DBStore --> TariffCalc["6.0 APERC FY 2026-27 Tariff Engine"]
    DBStore --> MLRun["7.0 ML Analyzer (RF, OLS, IsoForest, KMeans)"]
    Appliances["Appliances Table"] --> Recon["8.0 Meter Reconciliation & DSA Optimizer"]
    TariffCalc --> Recon
    MLRun --> Assistant["9.0 AI Assistant & Reports"]
    Recon --> Assistant
```

---

## 3. UML Class & Sequence Diagrams

### Core Service Class Diagram
```mermaid
classDiagram
    class OpenAIService {
        +sanitize_data(payload)
        +invoke_responses(instructions, input_payload)
        +generate_assistant_reply(query, context, history)
        +extract_bill_fields_from_image(image_bytes, mime)
        +explain_bill_intelligence(extracted, tariff, validation)
        +explain_ml_insights(ml_summary, household)
        +explain_and_prioritize_optimization(plans, appliances, household)
    }
    class TariffEngine {
        +get_tariff(provider_name)
        +calculate_bill(units_consumed, sanctioned_load_kw, provider_name)
        +attribute_appliance_costs(appliances, actual_meter_units)
    }
    class BillExtractor {
        +validate_upload(filename, content, max_size_mb)
        +extract_from_pdf(pdf_bytes)
        +mask_service_number(service_no)
        +parse_bill_text(raw_text)
        +validate_bill_data(...)
    }
    class ElectricityMLEngine {
        +run_linear_regression(bills)
        +train_and_forecast_random_forest(bills, appliances)
        +detect_consumption_anomalies(bills)
        +cluster_consumption_profiles(units)
        +analyze_seasonal_consumption(bills)
    }
    class OptimizationPlanGenerator {
        +generate_all_plans(appliances, actual_meter_units, provider_name)
    }
    OpenAIService --> BillExtractor : masks service number
    OptimizationPlanGenerator --> TariffEngine : computes APERC savings
    ElectricityMLEngine --> TariffEngine : attributes costs
```

### AI Assistant Sequence Diagram
```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant FE as Next.js (/assistant)
    participant API as FastAPI (/api/chat)
    participant Repo as DataRepo / Supabase RLS
    participant AI as OpenAIService (Responses API)

    U->>FE: Ask energy question
    FE->>API: POST /api/chat (Bearer JWT, query, history)
    API->>Repo: Fetch bills, appliances, household, ML forecast
    Repo-->>API: Verified household context
    API->>AI: sanitize_data() + client.responses.create()
    alt OpenAI key active & request succeeds
        AI-->>API: Grounded Markdown response
    else Missing key / timeout / API error
        API->>API: APERC deterministic fallback engine
    end
    API->>Repo: Persist chat turn in chat_history
    API-->>FE: JSON {content, evidence_data, ai_engine, is_fallback}
    FE-->>U: Render grounded answer + evidence card
```
