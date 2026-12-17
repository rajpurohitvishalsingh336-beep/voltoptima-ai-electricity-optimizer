-- ==============================================================================
-- AI ELECTRICITY CONSUMPTION OPTIMIZER
-- Production Database Schema, Security (RLS) Policies, Triggers & Views
-- Target: Supabase PostgreSQL
-- ==============================================================================

-- 1. Enable Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 2. User Profiles & Roles
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'consumer' CHECK (role IN ('consumer', 'community_admin', 'platform_admin')),
    phone_number TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 3. Household Details & Onboarding Settings
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.households (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    household_name TEXT NOT NULL DEFAULT 'Primary Household',
    household_type TEXT NOT NULL DEFAULT 'apartment' CHECK (household_type IN ('apartment', 'independent_house', 'villa', 'commercial_shop', 'institution')),
    num_members INTEGER NOT NULL DEFAULT 4 CHECK (num_members >= 1),
    state TEXT NOT NULL DEFAULT 'Maharashtra',
    city TEXT DEFAULT 'Mumbai',
    electricity_provider TEXT NOT NULL DEFAULT 'MSEDCL',
    consumer_number TEXT,
    sanctioned_load_kw NUMERIC(6, 2) NOT NULL DEFAULT 3.0 CHECK (sanctioned_load_kw > 0),
    monthly_budget NUMERIC(10, 2) NOT NULL DEFAULT 3000.00 CHECK (monthly_budget >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    grid_emission_factor NUMERIC(6, 4) NOT NULL DEFAULT 0.8200, -- kg CO2/kWh (Central Electricity Authority India avg)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 4. Tariff Structures & Slabs (Configurable, Non-Universal)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.tariff_structures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_name TEXT NOT NULL,
    state TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'domestic' CHECK (category IN ('domestic', 'commercial', 'industrial', 'agricultural')),
    sanctioned_load_min_kw NUMERIC(6, 2) DEFAULT 0,
    sanctioned_load_max_kw NUMERIC(6, 2) DEFAULT 50,
    fixed_charge_per_kw NUMERIC(8, 2) NOT NULL DEFAULT 110.00,
    duty_tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 16.00, -- 16% Electricity Duty
    fuel_adjustment_charge_per_kwh NUMERIC(6, 2) NOT NULL DEFAULT 0.65,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tariff_slabs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tariff_id UUID NOT NULL REFERENCES public.tariff_structures(id) ON DELETE CASCADE,
    slab_start NUMERIC(10, 2) NOT NULL, -- e.g. 0
    slab_end NUMERIC(10, 2), -- e.g. 100 (NULL for infinity/beyond)
    rate_per_kwh NUMERIC(8, 2) NOT NULL, -- e.g. 4.71
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 5. Electricity Bills (Verified Source of Truth)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.electricity_bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    household_id UUID REFERENCES public.households(id) ON DELETE SET NULL,
    bill_month INTEGER NOT NULL CHECK (bill_month BETWEEN 1 AND 12),
    bill_year INTEGER NOT NULL CHECK (bill_year BETWEEN 2000 AND 2100),
    billing_period_start DATE,
    billing_period_end DATE,
    billing_days INTEGER DEFAULT 30 CHECK (billing_days >= 1),
    previous_reading NUMERIC(12, 2) NOT NULL CHECK (previous_reading >= 0),
    current_reading NUMERIC(12, 2) NOT NULL CHECK (current_reading >= previous_reading),
    units_consumed NUMERIC(12, 2) NOT NULL CHECK (units_consumed >= 0),
    fixed_charges NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    energy_charges NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    fuel_adjustment_charges NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    electricity_duty_tax NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    other_charges NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    subsidies_adjustments NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    due_date DATE,
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('paid', 'unpaid', 'overdue')),
    bill_file_url TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_bill_month UNIQUE (user_id, bill_month, bill_year)
);

-- ==============================================================================
-- 6. Bill Extraction & Validation Engine
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.bill_extractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID REFERENCES public.electricity_bills(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_size_bytes INTEGER,
    raw_ocr_text TEXT,
    extracted_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    confidence_score NUMERIC(5, 2) DEFAULT 0.00,
    user_corrected_fields JSONB DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bill_validation_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID NOT NULL REFERENCES public.electricity_bills(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    is_valid BOOLEAN NOT NULL DEFAULT true,
    meter_reading_check_passed BOOLEAN NOT NULL DEFAULT true,
    billing_period_check_passed BOOLEAN NOT NULL DEFAULT true,
    itemized_sum_check_passed BOOLEAN NOT NULL DEFAULT true,
    tariff_reconciliation_passed BOOLEAN NOT NULL DEFAULT true,
    warnings JSONB DEFAULT '[]'::jsonb,
    discrepancy_amount NUMERIC(10, 2) DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 7. Appliances & Usage Calculation Engine
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.appliances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    household_id UUID REFERENCES public.households(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN (
        'air_conditioner', 'refrigerator', 'ceiling_fan', 'television', 
        'washing_machine', 'water_heater', 'led_lights', 'computer', 
        'water_pump', 'microwave', 'ev_charger', 'other'
    )),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
    rated_wattage NUMERIC(8, 2) NOT NULL CHECK (rated_wattage > 0),
    daily_usage_hours NUMERIC(4, 2) NOT NULL CHECK (daily_usage_hours BETWEEN 0 AND 24),
    days_used_per_month INTEGER NOT NULL DEFAULT 30 CHECK (days_used_per_month BETWEEN 1 AND 31),
    duty_cycle NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (duty_cycle BETWEEN 0.05 AND 1.00), -- 0.35-0.45 for Refrigerator compressor cycling
    efficiency_rating TEXT DEFAULT '3_star', -- 1_star to 5_star, inverter, etc.
    estimated_daily_kwh NUMERIC(8, 3) NOT NULL,
    estimated_monthly_kwh NUMERIC(8, 2) NOT NULL,
    estimated_monthly_cost NUMERIC(10, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 8. Monthly Analytics & Consumption Anomaly Detection
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.monthly_consumption_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    bill_id UUID REFERENCES public.electricity_bills(id) ON DELETE SET NULL,
    month_year TEXT NOT NULL, -- '2026-10'
    total_units NUMERIC(10, 2) NOT NULL,
    total_cost NUMERIC(10, 2) NOT NULL,
    avg_daily_units NUMERIC(8, 2) NOT NULL,
    mom_units_change_percent NUMERIC(6, 2) DEFAULT 0.00,
    mom_cost_change_percent NUMERIC(6, 2) DEFAULT 0.00,
    effective_unit_cost NUMERIC(8, 2) NOT NULL,
    is_anomaly BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_analytics_month UNIQUE (user_id, month_year)
);

CREATE TABLE IF NOT EXISTS public.consumption_anomalies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    bill_id UUID REFERENCES public.electricity_bills(id) ON DELETE CASCADE,
    anomaly_type TEXT NOT NULL CHECK (anomaly_type IN ('sudden_surge', 'cost_spike', 'daily_rate_outlier', 'tariff_mismatch', 'reading_inconsistency')),
    severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    description TEXT NOT NULL,
    metric_value NUMERIC(10, 2) NOT NULL,
    baseline_value NUMERIC(10, 2) NOT NULL,
    percentage_deviation NUMERIC(6, 2) NOT NULL,
    statistical_method TEXT NOT NULL DEFAULT 'IQR_and_ZScore',
    investigation_status TEXT NOT NULL DEFAULT 'flagged' CHECK (investigation_status IN ('flagged', 'reviewed', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 9. Machine Learning Forecasts & Model Registry
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.consumption_forecasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    target_month INTEGER NOT NULL CHECK (target_month BETWEEN 1 AND 12),
    target_year INTEGER NOT NULL CHECK (target_year BETWEEN 2000 AND 2100),
    model_name TEXT NOT NULL DEFAULT 'RandomForestRegressor', -- 'BaselineHistoricalAvg' or 'RandomForestRegressor'
    predicted_units NUMERIC(10, 2) NOT NULL,
    predicted_bill_amount NUMERIC(10, 2) NOT NULL,
    lower_bound_units NUMERIC(10, 2) NOT NULL,
    upper_bound_units NUMERIC(10, 2) NOT NULL,
    budget_exceed_risk BOOLEAN NOT NULL DEFAULT false,
    eval_mae NUMERIC(8, 2),
    eval_rmse NUMERIC(8, 2),
    training_samples_count INTEGER NOT NULL,
    features_used JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 10. Personalized Recommendations Engine
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.energy_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    finding TEXT NOT NULL,
    evidence TEXT NOT NULL,
    recommended_action TEXT NOT NULL,
    appliance_category TEXT,
    estimated_units_saved_monthly NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    estimated_cost_saved_monthly NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    difficulty TEXT NOT NULL DEFAULT 'easy' CHECK (difficulty IN ('easy', 'medium', 'hard')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    confidence_level TEXT NOT NULL DEFAULT 'high' CHECK (confidence_level IN ('low', 'medium', 'high')),
    is_implemented BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 11. AI Energy Assistant Chat Logs (Grounded on Verified Data)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.chat_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    evidence_data JSONB DEFAULT '{}'::jsonb,
    calculation_basis TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 12. Residential Community Energy Platform
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.communities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    description TEXT,
    invitation_code VARCHAR(16) NOT NULL UNIQUE,
    locality TEXT,
    city TEXT NOT NULL DEFAULT 'Mumbai',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_community_user UNIQUE (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.community_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    target_reduction_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.challenge_participations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge_id UUID NOT NULL REFERENCES public.community_challenges(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    baseline_monthly_kwh NUMERIC(10, 2) NOT NULL,
    current_period_kwh NUMERIC(10, 2) DEFAULT 0.00,
    units_saved NUMERIC(10, 2) DEFAULT 0.00,
    is_completed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_challenge_participant UNIQUE (challenge_id, user_id)
);

-- ==============================================================================
-- 13. Environmental Impact & Carbon Avoidance
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.environmental_impact_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    month_year TEXT NOT NULL,
    units_saved_kwh NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    co2_emissions_avoided_kg NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    trees_equivalent NUMERIC(6, 2) NOT NULL DEFAULT 0.00, -- 1 urban tree absorbs ~21.77 kg CO2/year (~1.81 kg/month)
    grid_emission_factor NUMERIC(6, 4) NOT NULL DEFAULT 0.8200,
    emission_factor_source TEXT NOT NULL DEFAULT 'CEA India Baseline Database 2024 (v19)',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_env_record UNIQUE (user_id, month_year)
);

-- ==============================================================================
-- 14. Notifications & Alerts
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('budget_exceed_warning', 'bill_reminder', 'anomaly_detected', 'new_recommendation', 'challenge_update', 'system')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    action_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 15. User Feedback
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN ('general', 'bill_extraction', 'ml_prediction', 'ui_ux', 'feature_request')),
    message TEXT NOT NULL,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 16. Row Level Security (RLS) Configuration
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_slabs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.electricity_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_validation_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appliances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_consumption_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumption_anomalies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumption_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.energy_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_participations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.environmental_impact_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can view and edit their own profile; Platform Admins can view all
CREATE POLICY "Users can manage own profile" ON public.profiles
    FOR ALL USING (auth.uid() = id);

-- Households: Users manage their own households
CREATE POLICY "Users can manage own household" ON public.households
    FOR ALL USING (auth.uid() = user_id);

-- Tariffs: Everyone can read tariffs; platform admins can modify
CREATE POLICY "Everyone can read tariff structures" ON public.tariff_structures
    FOR SELECT USING (true);

CREATE POLICY "Everyone can read tariff slabs" ON public.tariff_slabs
    FOR SELECT USING (true);

-- Electricity Bills: Users manage their own bills only
CREATE POLICY "Users manage own electricity bills" ON public.electricity_bills
    FOR ALL USING (auth.uid() = user_id);

-- Bill Extractions & Validation
CREATE POLICY "Users manage own bill extractions" ON public.bill_extractions
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users manage own validation results" ON public.bill_validation_results
    FOR ALL USING (auth.uid() = user_id);

-- Appliances
CREATE POLICY "Users manage own appliances" ON public.appliances
    FOR ALL USING (auth.uid() = user_id);

-- Analytics & Anomalies
CREATE POLICY "Users view own analytics" ON public.monthly_consumption_analytics
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users view own anomalies" ON public.consumption_anomalies
    FOR ALL USING (auth.uid() = user_id);

-- Forecasts & Recommendations
CREATE POLICY "Users manage own forecasts" ON public.consumption_forecasts
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users manage own recommendations" ON public.energy_recommendations
    FOR ALL USING (auth.uid() = user_id);

-- Chat History
CREATE POLICY "Users manage own chat history" ON public.chat_history
    FOR ALL USING (auth.uid() = user_id);

-- Communities: Members can see community details, creator can update
CREATE POLICY "Community access policy" ON public.communities
    FOR SELECT USING (true);

CREATE POLICY "Community creator manage" ON public.communities
    FOR ALL USING (auth.uid() = creator_id);

CREATE POLICY "Community members manage own membership" ON public.community_members
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Members view other members in same community" ON public.community_members
    FOR SELECT USING (
        community_id IN (
            SELECT cm.community_id FROM public.community_members cm WHERE cm.user_id = auth.uid()
        )
    );

CREATE POLICY "Community challenges viewable by community members" ON public.community_challenges
    FOR SELECT USING (
        community_id IN (
            SELECT cm.community_id FROM public.community_members cm WHERE cm.user_id = auth.uid()
        )
    );

CREATE POLICY "Users manage own challenge participation" ON public.challenge_participations
    FOR ALL USING (auth.uid() = user_id);

-- Environmental Records
CREATE POLICY "Users view own environmental impact" ON public.environmental_impact_records
    FOR ALL USING (auth.uid() = user_id);

-- Notifications
CREATE POLICY "Users manage own notifications" ON public.notifications
    FOR ALL USING (auth.uid() = user_id);

-- Feedback
CREATE POLICY "Users manage own feedback" ON public.feedback
    FOR ALL USING (auth.uid() = user_id);

-- ==============================================================================
-- 17. Aggregated Community Statistics View (Privacy-Safe Anonymized Aggregation)
-- ==============================================================================
CREATE OR REPLACE VIEW public.community_aggregated_stats AS
SELECT 
    c.id AS community_id,
    c.name AS community_name,
    COUNT(DISTINCT cm.user_id) AS total_households,
    COALESCE(SUM(b.units_consumed), 0) AS total_community_kwh,
    COALESCE(AVG(b.units_consumed), 0) AS avg_household_kwh,
    COALESCE(SUM(env.co2_emissions_avoided_kg), 0) AS total_co2_avoided_kg
FROM public.communities c
LEFT JOIN public.community_members cm ON c.id = cm.community_id
LEFT JOIN public.electricity_bills b ON cm.user_id = b.user_id
LEFT JOIN public.environmental_impact_records env ON cm.user_id = env.user_id
GROUP BY c.id, c.name;

-- ==============================================================================
-- 18. Auto Profile Sync Trigger on Auth Signup
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', 'Energy Consumer'),
        COALESCE(NEW.raw_user_meta_data->>'role', 'consumer')
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.households (user_id, household_name, state, electricity_provider, monthly_budget)
    VALUES (
        NEW.id,
        'Home',
        COALESCE(NEW.raw_user_meta_data->>'state', 'Maharashtra'),
        COALESCE(NEW.raw_user_meta_data->>'electricity_provider', 'MSEDCL'),
        COALESCE((NEW.raw_user_meta_data->>'monthly_budget')::numeric, 3000.00)
    )
    ON CONFLICT DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
