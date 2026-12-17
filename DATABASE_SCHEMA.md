# Database Schema Specification — VoltOptima (Supabase PostgreSQL)

## 1. Migrations Overview
Migrations live in `supabase/migrations/` and must be executed sequentially:
1. `001_initial_schema.sql` — Core tables (`profiles`, `households`, `tariff_structures`, `tariff_slabs`, `electricity_bills`, `bill_extractions`, `bill_validation_results`, `appliances`, `monthly_consumption_analytics`, `consumption_anomalies`, `consumption_forecasts`, `energy_recommendations`, `chat_history`, `communities`, `community_members`, `community_challenges`, `challenge_participations`, `environmental_impact_records`, `notifications`, `feedback`), RLS policies, `community_aggregated_stats` view, and `handle_new_user()` trigger.
2. `002_andhra_pradesh_upgrade.sql` — Extends `appliances` (`brand_model`, `is_inverter`, `appliance_type`), adds `appliance_measurements` and `bill_reconciliations` with RLS, and seeds APERC FY 2026-27 Category I(A) telescopic slabs for `APSPDCL`, `APCPDCL`, and `APEPDCL`.
3. `003_security_and_ai_fixes.sql` — Expands `appliances.category` CHECK constraint to cover all 16 UI categories, ensures `discom_name`/`consumer_service_number`/`masked_service_number` columns on `electricity_bills`, creates persistent `optimization_goals` table with RLS, fixes self-referencing RLS recursion on `community_members` via `is_community_member()`, fixes the Cartesian join in `community_aggregated_stats`, defaults new signups to Andhra Pradesh (`APSPDCL`), and configures private storage bucket `electricity-bills` (10 MB, PDF/PNG/JPG/JPEG, user-folder RLS).

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o{ HOUSEHOLDS : owns
    PROFILES ||--o{ ELECTRICITY_BILLS : uploads
    PROFILES ||--o{ APPLIANCES : registers
    PROFILES ||--o{ OPTIMIZATION_GOALS : configures
    PROFILES ||--o{ CONSUMPTION_ANOMALIES : triggers
    PROFILES ||--o{ CONSUMPTION_FORECASTS : generates
    PROFILES ||--o{ CHAT_HISTORY : logs
    PROFILES ||--o{ BILL_RECONCILIATIONS : audits
    ELECTRICITY_BILLS ||--o{ BILL_EXTRACTIONS : parsed_by
    ELECTRICITY_BILLS ||--o{ BILL_VALIDATION_RESULTS : validated_by
    ELECTRICITY_BILLS ||--o{ BILL_RECONCILIATIONS : reconciled_with
    TARIFF_STRUCTURES ||--|{ TARIFF_SLABS : defines
    COMMUNITIES ||--o{ COMMUNITY_MEMBERS : has
    COMMUNITIES ||--o{ COMMUNITY_CHALLENGES : hosts
```

---

## 3. Security & Row-Level Security (RLS)
- Every user-owned table enables `ROW LEVEL SECURITY` with `auth.uid() = user_id` (or `auth.uid() = id` on `profiles`).
- `tariff_structures` and `tariff_slabs` are read-only for clients (`SELECT USING (true)`).
- Private bill files are stored in bucket `electricity-bills` (`public = false`) under prefix `<auth.uid()>/`, enforced by `storage.objects` policies.
- Community analytics are exposed only as aggregated sums/averages in `public.community_aggregated_stats`.
