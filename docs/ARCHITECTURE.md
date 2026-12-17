# Architecture Specification — AI Electricity Consumption Optimizer

## 1. System Overview
The **AI Electricity Consumption Optimizer** is a production-grade, full-stack energy intelligence platform engineered to eliminate energy waste, prevent unexpected bill surges, validate meter accuracy, and provide grounded AI advisory for residential and commercial consumers.

```mermaid
flowchart TD
    User["Consumer / Community Admin / Auditor"] -->|HTTPS / WSS| Frontend["Next.js 15 App Router Frontend"]
    
    subgraph "Frontend Layer (Port 3000)"
        UI["shadcn/ui + Tailwind CSS"]
        Charts["Recharts Analytics Visualizer"]
        SupaAuthClient["Supabase Auth & Session Manager"]
    end
    
    Frontend -->|JWT Bearer REST| Backend["FastAPI Python Core (Port 8000)"]
    Frontend -->|Auth & Live Sync| SupabaseDB["Supabase PostgreSQL 16"]
    
    subgraph "Backend Intelligence & ML Engine"
        TariffEngine["Tariff Slab Calculation Engine"]
        BillExtractor["Document OCR & Reading Validator"]
        AnomalyDetector["IQR & Z-Score Anomaly Detector"]
        MLForecaster["RandomForestRegressor & Time-Series Engine"]
        Assistant["Grounded AI Energy Assistant & Deterministic Fallback"]
        CarbonCalc["CEA India Carbon & Tree Calculator"]
    end
    
    Backend -->|PostgREST (RLS Enforced)| SupabaseDB
    Backend -.->|Optional Chat LLM| OpenAI["OpenAI API (GPT-4o-mini)"]
```

---

## 2. Security Architecture & Zero-Knowledge Community Isolation
1. **Row-Level Security (RLS)**: Every database table (`profiles`, `households`, `electricity_bills`, `appliances`, `consumption_forecasts`, `chat_history`) enforces strict PostgreSQL RLS policies where `auth.uid() = user_id`.
2. **Community Aggregation Privacy**: Individual household bills and appliance lists are never shared across community members. The community dashboard executes anonymous PostgreSQL views (`public.community_aggregated_stats`) calculating cluster sums and averages without exposing personal consumption records.
3. **Deterministic Grounded AI**: The chatbot and recommendation engine strictly query verified database records. In absence of an OpenAI key, the platform uses a deterministic calculation engine, ensuring zero hallucinations.
