-- ==============================================================================
-- AI ELECTRICITY CONSUMPTION OPTIMIZER: SEED DATA
-- Real-world tariffs, slabs, community challenges, and demo baseline data
-- ==============================================================================

-- 1. Insert Real Tariff Structures
-- MSEDCL (Maharashtra State Electricity Distribution Co. Ltd) Residential Tariff
INSERT INTO public.tariff_structures (id, provider_name, state, category, fixed_charge_per_kw, duty_tax_percent, fuel_adjustment_charge_per_kwh, description)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'MSEDCL', 'Maharashtra', 'domestic', 128.00, 16.00, 0.65, 'Maharashtra State Electricity Distribution Co Domestic LT-I'),
    ('22222222-2222-2222-2222-222222222222', 'BESCOM', 'Karnataka', 'domestic', 110.00, 9.00, 0.43, 'Bangalore Electricity Supply Company LT-2(a) Domestic'),
    ('33333333-3333-3333-3333-333333333333', 'Tata Power Mumbai', 'Maharashtra', 'domestic', 140.00, 16.00, 0.55, 'Tata Power LT-I Residential Mumbai')
ON CONFLICT (id) DO NOTHING;

-- MSEDCL Slabs (0-100: Rs 4.71, 101-300: Rs 10.29, 301-500: Rs 14.55, >500: Rs 16.64)
INSERT INTO public.tariff_slabs (tariff_id, slab_start, slab_end, rate_per_kwh)
VALUES
    ('11111111-1111-1111-1111-111111111111', 0, 100, 4.71),
    ('11111111-1111-1111-1111-111111111111', 100, 300, 10.29),
    ('11111111-1111-1111-1111-111111111111', 300, 500, 14.55),
    ('11111111-1111-1111-1111-111111111111', 500, NULL, 16.64)
ON CONFLICT DO NOTHING;

-- BESCOM Slabs (0-50: Rs 4.15, 51-100: Rs 5.60, >100: Rs 7.15)
INSERT INTO public.tariff_slabs (tariff_id, slab_start, slab_end, rate_per_kwh)
VALUES
    ('22222222-2222-2222-2222-222222222222', 0, 50, 4.15),
    ('22222222-2222-2222-2222-222222222222', 50, 100, 5.60),
    ('22222222-2222-2222-2222-222222222222', 100, NULL, 7.15)
ON CONFLICT DO NOTHING;

-- Tata Power Mumbai Slabs (0-100: Rs 4.96, 101-300: Rs 8.12, >300: Rs 11.24)
INSERT INTO public.tariff_slabs (tariff_id, slab_start, slab_end, rate_per_kwh)
VALUES
    ('33333333-3333-3333-3333-333333333333', 0, 100, 4.96),
    ('33333333-3333-3333-3333-333333333333', 100, 300, 8.12),
    ('33333333-3333-3333-3333-333333333333', 300, NULL, 11.24)
ON CONFLICT DO NOTHING;
