-- ==============================================================================
-- VOLTOPTIMA SECURITY, SCHEMA CONSISTENCY & PRIVATE STORAGE MIGRATION
-- Migration: 003_security_and_ai_fixes.sql
-- Safe to run on top of 001_initial_schema.sql + 002_andhra_pradesh_upgrade.sql
-- ==============================================================================

-- 1. Expand appliances.category CHECK constraint to include all UI/schema categories
ALTER TABLE public.appliances
    DROP CONSTRAINT IF EXISTS appliances_category_check;

ALTER TABLE public.appliances
    ADD CONSTRAINT appliances_category_check CHECK (
        category IN (
            'air_conditioner', 'refrigerator', 'ceiling_fan', 'television',
            'washing_machine', 'water_heater', 'led_lights', 'lighting',
            'computer', 'laptop', 'water_pump', 'microwave', 'electric_iron',
            'kitchen', 'ev_charger', 'other'
        )
    );

-- 2. Add DISCOM & masked service number columns on electricity_bills if absent
ALTER TABLE public.electricity_bills
    ADD COLUMN IF NOT EXISTS discom_name TEXT DEFAULT 'APSPDCL',
    ADD COLUMN IF NOT EXISTS consumer_service_number TEXT,
    ADD COLUMN IF NOT EXISTS masked_service_number TEXT;

-- 3. Persistent Optimization Goals table (replaces volatile memory cache)
CREATE TABLE IF NOT EXISTS public.optimization_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    goals JSONB NOT NULL DEFAULT '["reduce_bill", "reduce_kwh"]'::jsonb,
    target_reduction_percent NUMERIC(5, 2) NOT NULL DEFAULT 15.00 CHECK (target_reduction_percent BETWEEN 1 AND 60),
    desired_monthly_budget NUMERIC(10, 2) NOT NULL DEFAULT 2500.00 CHECK (desired_monthly_budget >= 0),
    protected_appliances JSONB NOT NULL DEFAULT '["Refrigerator"]'::jsonb,
    preference_priority TEXT NOT NULL DEFAULT 'minimum_cost',
    comfort_priority_level TEXT NOT NULL DEFAULT 'balanced',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.optimization_goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own optimization goals" ON public.optimization_goals;
CREATE POLICY "Users manage own optimization goals" ON public.optimization_goals
    FOR ALL USING (auth.uid() = user_id);

-- 4. Fix self-referencing RLS recursion on public.community_members
CREATE OR REPLACE FUNCTION public.is_community_member(target_community_id UUID, target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.community_members cm
        WHERE cm.community_id = target_community_id
          AND cm.user_id = target_user_id
    );
$$;

DROP POLICY IF EXISTS "Members view other members in same community" ON public.community_members;
CREATE POLICY "Members view other members in same community" ON public.community_members
    FOR SELECT USING (
        auth.uid() = user_id OR public.is_community_member(community_id, auth.uid())
    );

-- 5. Fix Cartesian product bug in community_aggregated_stats view
CREATE OR REPLACE VIEW public.community_aggregated_stats AS
SELECT
    c.id AS community_id,
    c.name AS community_name,
    COUNT(DISTINCT cm.user_id) AS total_households,
    COALESCE(SUM(bill_agg.total_kwh), 0) AS total_community_kwh,
    COALESCE(AVG(bill_agg.avg_kwh), 0) AS avg_household_kwh,
    COALESCE(SUM(env_agg.total_co2_kg), 0) AS total_co2_avoided_kg
FROM public.communities c
LEFT JOIN public.community_members cm ON c.id = cm.community_id
LEFT JOIN (
    SELECT user_id, SUM(units_consumed) AS total_kwh, AVG(units_consumed) AS avg_kwh
    FROM public.electricity_bills
    GROUP BY user_id
) bill_agg ON cm.user_id = bill_agg.user_id
LEFT JOIN (
    SELECT user_id, SUM(co2_emissions_avoided_kg) AS total_co2_kg
    FROM public.environmental_impact_records
    GROUP BY user_id
) env_agg ON cm.user_id = env_agg.user_id
GROUP BY c.id, c.name;

-- 6. Default new signups to Andhra Pradesh (APSPDCL) when state/provider not specified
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
        COALESCE(NEW.raw_user_meta_data->>'household_name', 'Home'),
        COALESCE(NEW.raw_user_meta_data->>'state', 'Andhra Pradesh'),
        COALESCE(NEW.raw_user_meta_data->>'electricity_provider', 'APSPDCL'),
        COALESCE((NEW.raw_user_meta_data->>'monthly_budget')::numeric, 2500.00)
    )
    ON CONFLICT DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Private Supabase Storage Bucket for Electricity Bills (10 MB limit, PDF/Image MIME types)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'electricity-bills',
    'electricity-bills',
    false,
    10485760,
    ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];

DROP POLICY IF EXISTS "Users upload own private bills" ON storage.objects;
CREATE POLICY "Users upload own private bills" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'electricity-bills'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users view own private bills" ON storage.objects;
CREATE POLICY "Users view own private bills" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'electricity-bills'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users delete own private bills" ON storage.objects;
CREATE POLICY "Users delete own private bills" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'electricity-bills'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
