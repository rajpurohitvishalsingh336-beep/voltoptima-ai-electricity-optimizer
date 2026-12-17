-- ==============================================================================
-- MAJOR UPGRADE: ANDHRA PRADESH ELECTRICITY TARIFFS & BILL RECONCILIATION
-- Migration: 002_andhra_pradesh_upgrade.sql
-- ==============================================================================

-- 1. Extend Appliances Table with Brand/Model & Inverter Details
ALTER TABLE public.appliances
ADD COLUMN IF NOT EXISTS brand_model TEXT DEFAULT 'Generic / Standard',
ADD COLUMN IF NOT EXISTS is_inverter BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS appliance_type TEXT DEFAULT 'standard';

-- 2. Smart Plug & Sub-meter Measurements Table (Future IoT integration)
CREATE TABLE IF NOT EXISTS public.appliance_measurements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    appliance_id UUID REFERENCES public.appliances(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL, -- Smart plug MAC / IoT ID
    measurement_type TEXT NOT NULL DEFAULT 'actual_measured' CHECK (measurement_type IN ('actual_measured', 'estimated', 'predicted')),
    measured_power_watts NUMERIC(8, 2),
    measured_kwh NUMERIC(10, 3) NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Bill & Appliance Reconciliation Logs Table
CREATE TABLE IF NOT EXISTS public.bill_reconciliations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    bill_id UUID REFERENCES public.electricity_bills(id) ON DELETE CASCADE,
    actual_meter_units NUMERIC(10, 2) NOT NULL,
    total_estimated_appliance_kwh NUMERIC(10, 2) NOT NULL,
    unallocated_units_kwh NUMERIC(10, 2) NOT NULL,
    unallocated_cost_inr NUMERIC(10, 2) NOT NULL,
    reconciliation_status TEXT NOT NULL CHECK (reconciliation_status IN ('matched', 'unallocated_units', 'overestimated_appliances')),
    explanation TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS on new tables
ALTER TABLE public.appliance_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_reconciliations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own appliance measurements" ON public.appliance_measurements
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users view own bill reconciliations" ON public.bill_reconciliations
    FOR ALL USING (auth.uid() = user_id);

-- 4. Seed Official APERC FY 2026-27 Tariffs for APSPDCL, APCPDCL, APEPDCL
INSERT INTO public.tariff_structures (id, provider_name, state, category, fixed_charge_per_kw, duty_tax_percent, fuel_adjustment_charge_per_kwh, effective_from, description)
VALUES 
    ('44444444-4444-4444-4444-444444444444', 'APSPDCL', 'Andhra Pradesh', 'domestic', 75.00, 6.00, 0.25, '2026-04-01', 'Andhra Pradesh Southern Power Distribution Co Ltd - APERC FY 2026-27 Category I(A) Telescopic'),
    ('55555555-5555-5555-5555-555555555555', 'APCPDCL', 'Andhra Pradesh', 'domestic', 75.00, 6.00, 0.25, '2026-04-01', 'Andhra Pradesh Central Power Distribution Corp Ltd - APERC FY 2026-27 Category I(A) Telescopic'),
    ('66666666-6666-6666-6666-666666666666', 'APEPDCL', 'Andhra Pradesh', 'domestic', 75.00, 6.00, 0.25, '2026-04-01', 'Andhra Pradesh Eastern Power Distribution Co Ltd - APERC FY 2026-27 Category I(A) Telescopic')
ON CONFLICT (id) DO UPDATE SET 
    provider_name = EXCLUDED.provider_name,
    description = EXCLUDED.description;

-- APSPDCL Slabs (0-30: 1.90, 31-75: 3.00, 76-125: 4.50, 126-225: 6.00, 226-400: 8.75, >400: 9.75)
INSERT INTO public.tariff_slabs (tariff_id, slab_start, slab_end, rate_per_kwh)
VALUES
    ('44444444-4444-4444-4444-444444444444', 0, 30, 1.90),
    ('44444444-4444-4444-4444-444444444444', 30, 75, 3.00),
    ('44444444-4444-4444-4444-444444444444', 75, 125, 4.50),
    ('44444444-4444-4444-4444-444444444444', 125, 225, 6.00),
    ('44444444-4444-4444-4444-444444444444', 225, 400, 8.75),
    ('44444444-4444-4444-4444-444444444444', 400, NULL, 9.75)
ON CONFLICT DO NOTHING;

-- APCPDCL Slabs
INSERT INTO public.tariff_slabs (tariff_id, slab_start, slab_end, rate_per_kwh)
VALUES
    ('55555555-5555-5555-5555-555555555555', 0, 30, 1.90),
    ('55555555-5555-5555-5555-555555555555', 30, 75, 3.00),
    ('55555555-5555-5555-5555-555555555555', 75, 125, 4.50),
    ('55555555-5555-5555-5555-555555555555', 125, 225, 6.00),
    ('55555555-5555-5555-5555-555555555555', 225, 400, 8.75),
    ('55555555-5555-5555-5555-555555555555', 400, NULL, 9.75)
ON CONFLICT DO NOTHING;

-- APEPDCL Slabs
INSERT INTO public.tariff_slabs (tariff_id, slab_start, slab_end, rate_per_kwh)
VALUES
    ('66666666-6666-6666-6666-666666666666', 0, 30, 1.90),
    ('66666666-6666-6666-6666-666666666666', 30, 75, 3.00),
    ('66666666-6666-6666-6666-666666666666', 75, 125, 4.50),
    ('66666666-6666-6666-6666-666666666666', 125, 225, 6.00),
    ('66666666-6666-6666-6666-666666666666', 225, 400, 8.75),
    ('66666666-6666-6666-6666-666666666666', 400, NULL, 9.75)
ON CONFLICT DO NOTHING;
