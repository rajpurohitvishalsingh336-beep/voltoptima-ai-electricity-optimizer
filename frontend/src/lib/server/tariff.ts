/**
 * Authoritative APERC FY 2026-27 Domestic Category I(A) Telescopic Tariff Engine,
 * Meter Math Validation, Service Number Masking & CEA India Carbon Calculator.
 */

export interface SlabLine {
  slab: string;
  units: number;
  rate: number;
  cost: number;
}

export interface TariffBreakdown {
  provider_name: string;
  units_consumed: number;
  tariff_category: string;
  slab_breakdown: SlabLine[];
  energy_charges: number;
  fixed_charges: number;
  electricity_duty_tax: number;
  fuel_adjustment_charges: number;
  total_payable: number;
  effective_cost_per_unit: number;
  marginal_slab_rate: number;
}

const AP_DISCOMS = new Set(["APSPDCL", "APCPDCL", "APEPDCL"]);

const APERC_SLABS: Array<[number, number, number, number, string]> = [
  [0, 30, 1.9, 25, "0–30 Units"],
  [30, 75, 3.0, 35, "31–75 Units"],
  [75, 125, 4.5, 55, "76–125 Units"],
  [125, 225, 6.0, 65, "126–225 Units"],
  [225, 400, 8.75, 75, "226–400 Units"],
  [400, Infinity, 9.75, 85, "Above 400 Units"],
];

export function normalizeProviderName(provider?: string | null): string {
  const clean = String(provider || "APSPDCL").trim().toUpperCase();
  if (AP_DISCOMS.has(clean)) return clean;
  if (clean.includes("CENTRAL") || clean.includes("APCPDCL")) return "APCPDCL";
  if (clean.includes("EASTERN") || clean.includes("APEPDCL")) return "APEPDCL";
  if (clean.includes("SOUTHERN") || clean.includes("APSPDCL")) return "APSPDCL";
  if (clean.includes("MSEDCL")) return "MSEDCL";
  if (clean.includes("BESCOM")) return "BESCOM";
  return clean || "APSPDCL";
}

export function calculateBill(
  unitsConsumed: number,
  sanctionedLoadKw = 2.0,
  providerName = "APSPDCL"
): TariffBreakdown {
  const units = Math.max(0, Number(unitsConsumed) || 0);
  const loadKw = Math.max(0.5, Number(sanctionedLoadKw) || 2.0);
  const provider = normalizeProviderName(providerName);

  const slabBreakdown: SlabLine[] = [];
  let energyCharges = 0;
  let customerCharge = 25;
  let marginalRate = 1.9;

  if (AP_DISCOMS.has(provider)) {
    for (const [low, high, rate, fixed, label] of APERC_SLABS) {
      if (units <= low) break;
      const slabUnits = Math.min(units, high) - low;
      const slabCost = slabUnits * rate;
      energyCharges += slabCost;
      customerCharge = fixed;
      marginalRate = rate;
      slabBreakdown.push({
        slab: label,
        units: Math.round(slabUnits * 100) / 100,
        rate,
        cost: Math.round(slabCost * 100) / 100,
      });
    }
    const fixedCharges = Number(customerCharge.toFixed(2));
    const electricityDuty = Math.round(units * 0.06 * 100) / 100;
    const fac = Math.round(units * 0.25 * 100) / 100;
    const totalPayable =
      Math.round((energyCharges + fixedCharges + electricityDuty + fac) * 100) / 100;

    return {
      provider_name: provider,
      units_consumed: Math.round(units * 100) / 100,
      tariff_category: "LT Domestic Category I(A) - Telescopic (APERC FY 2026-27)",
      slab_breakdown: slabBreakdown,
      energy_charges: Math.round(energyCharges * 100) / 100,
      fixed_charges: fixedCharges,
      electricity_duty_tax: electricityDuty,
      fuel_adjustment_charges: fac,
      total_payable: totalPayable,
      effective_cost_per_unit: units > 0 ? Math.round((totalPayable / units) * 100) / 100 : 0,
      marginal_slab_rate: marginalRate,
    };
  }

  // Generic state tariff (BESCOM / MSEDCL)
  const genericSlabs: Array<[number, number, number, string]> =
    provider === "MSEDCL"
      ? [
          [0, 100, 4.71, "0–100 Units"],
          [100, 300, 10.29, "101–300 Units"],
          [300, 500, 14.55, "301–500 Units"],
          [500, Infinity, 16.64, "Above 500 Units"],
        ]
      : [
          [0, 100, 4.75, "0–100 Units"],
          [100, 200, 7.0, "101–200 Units"],
          [200, Infinity, 8.2, "Above 200 Units"],
        ];

  for (const [low, high, rate, label] of genericSlabs) {
    if (units <= low) break;
    const slabUnits = Math.min(units, high) - low;
    const cost = slabUnits * rate;
    energyCharges += cost;
    marginalRate = rate;
    slabBreakdown.push({
      slab: label,
      units: Math.round(slabUnits * 100) / 100,
      rate,
      cost: Math.round(cost * 100) / 100,
    });
  }
  const fixedCharges = Math.round(loadKw * 100 * 100) / 100;
  const electricityDuty = Math.round(energyCharges * 0.09 * 100) / 100;
  const totalPayable =
    Math.round((energyCharges + fixedCharges + electricityDuty) * 100) / 100;

  return {
    provider_name: provider,
    units_consumed: Math.round(units * 100) / 100,
    tariff_category: `${provider} Residential LT`,
    slab_breakdown: slabBreakdown,
    energy_charges: Math.round(energyCharges * 100) / 100,
    fixed_charges: fixedCharges,
    electricity_duty_tax: electricityDuty,
    fuel_adjustment_charges: 0,
    total_payable: totalPayable,
    effective_cost_per_unit: units > 0 ? Math.round((totalPayable / units) * 100) / 100 : 0,
    marginal_slab_rate: marginalRate,
  };
}

export function maskServiceNumber(scNo?: string | null): string {
  const digits = String(scNo || "").trim();
  if (!digits) return "Not Provided";
  if (digits.length <= 6) {
    return `${digits[0]}${"*".repeat(Math.max(1, digits.length - 2))}${digits[digits.length - 1]}`;
  }
  return `${digits.slice(0, 4)}${"*".repeat(digits.length - 7)}${digits.slice(-3)}`;
}

export function validateBillData(params: {
  units_consumed: number;
  previous_reading?: number | null;
  current_reading?: number | null;
  total_amount: number;
  fixed_charges?: number | null;
  energy_charges?: number | null;
  electricity_duty?: number | null;
  billing_days?: number | null;
}) {
  const warnings: string[] = [];
  let meterPass = true;
  let sumPass = true;

  const prev = Number(params.previous_reading ?? 0);
  const curr = Number(params.current_reading ?? 0);
  const units = Number(params.units_consumed ?? 0);
  if (curr > 0 && prev >= 0 && Math.abs(curr - prev - units) > 2) {
    meterPass = false;
    warnings.push(
      `Meter reading difference (${curr} - ${prev} = ${(curr - prev).toFixed(1)} kWh) differs from billed units (${units} kWh).`
    );
  }

  const itemized =
    Number(params.fixed_charges ?? 0) +
    Number(params.energy_charges ?? 0) +
    Number(params.electricity_duty ?? 0);
  if (itemized > 0 && itemized > params.total_amount + 20) {
    sumPass = false;
    warnings.push(
      `Itemized charges sum (₹${itemized.toFixed(2)}) exceeds total payable (₹${params.total_amount.toFixed(2)}).`
    );
  }

  const days = Number(params.billing_days ?? 30);
  if (days < 15 || days > 65) {
    warnings.push(`Unusual billing cycle duration (${days} days).`);
  }

  return {
    is_valid: meterPass && sumPass && warnings.length === 0,
    meter_reading_check_passed: meterPass,
    itemized_sum_check_passed: sumPass,
    warnings,
  };
}

export function calculateCarbonImpact(unitsSavedKwh: number, gridFactor = 0.82) {
  const saved = Math.max(0, Number(unitsSavedKwh) || 0);
  const co2Kg = Math.round(saved * gridFactor * 100) / 100;
  return {
    units_saved_kwh: Math.round(saved * 100) / 100,
    co2_avoided_kg: co2Kg,
    trees_equivalent: Math.round((co2Kg / 21.77) * 100) / 100,
    coal_avoided_kg: Math.round(saved * 0.55 * 100) / 100,
    car_km_avoided: Math.round((co2Kg / 0.17) * 100) / 100,
    grid_emission_factor: gridFactor,
    emission_factor_source: "Central Electricity Authority (CEA) India Database v19",
    methodology: "1 kWh saved avoids 0.820 kg CO2e on Indian thermal-dominant grid; 1 mature tree absorbs ~21.77 kg CO2/year.",
  };
}
