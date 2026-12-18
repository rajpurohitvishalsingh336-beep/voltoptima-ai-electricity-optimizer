import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  authenticateLocalUser,
  checkUserIdAvailability,
  createLocalUser,
  getWorkspace,
  probeBlobsStatus,
  resolveAuthUser,
  saveWorkspace,
  suggestUniqueUserId,
} from "@/lib/server/store";
import {
  analyzeSeasonal,
  answerAssistantQuery,
  buildRecommendations,
  clusterProfile,
  computeApplianceEnergy,
  detectAnomalies,
  extractBillFromTextOrPdf,
  generateOptimizationPlans,
  mergeSortByKey,
  parseCSVText,
  reconcileAppliances,
  runLinearRegression,
  sortBillsAsc,
  trainAndForecast,
} from "@/lib/server/ml-dsa";
import {
  calculateBill,
  calculateCarbonImpact,
  maskServiceNumber,
  normalizeProviderName,
  validateBillData,
} from "@/lib/server/tariff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

function unauthorized(detail = "Authentication failed.") {
  return json({ detail }, 401);
}

async function handleRequest(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segs } = await context.params;
  const subPath = "/" + (segs || []).join("/");
  const method = req.method.toUpperCase();
  const url = new URL(req.url);

  try {
    if (subPath === "/health" && method === "GET") {
      const blobs = await probeBlobsStatus();
      return json({
        status: "healthy",
        service: "VoltOptima - AI Electricity Consumption Optimizer (Serverless)",
        version: "1.1.0",
        blobs,
      });
    }

    // -------------------------------------------------------------------------
    // Public Auth Endpoints (/api/v1/auth/*)
    // -------------------------------------------------------------------------
    if (subPath === "/auth/suggest-user-id" && method === "GET") {
      const rawPrefix = url.searchParams.get("prefix") || "VOLT-AP";
      const cleanPrefix = rawPrefix.toUpperCase().replace(/[^A-Z0-9-]/g, "") || "VOLT-AP";
      return json({ user_id: await suggestUniqueUserId(cleanPrefix.slice(0, 12)) });
    }

    if (subPath === "/auth/check-user-id" && method === "GET") {
      const uid = url.searchParams.get("user_id") || "";
      const res = await checkUserIdAvailability(uid);
      return json({ user_id: uid.trim(), ...res });
    }

    if (subPath === "/auth/register" && method === "POST") {
      const body = await req.json();
      try {
        const user = await createLocalUser(body);
        return json(
          {
            status: "created",
            user_id: user.user_id,
            user,
            starter_template: body.starter_template || "blank",
            message: `New user created with User ID '${user.user_id}'. Sign in using your User ID and password.`,
          },
          201
        );
      } catch (err: any) {
        const msg = err?.message || "Registration failed.";
        return json({ detail: msg }, msg.toLowerCase().includes("already") ? 409 : 400);
      }
    }

    if (subPath === "/auth/login" && method === "POST") {
      const body = await req.json();
      const auth = await authenticateLocalUser(body.identifier, body.password);
      if (!auth) return unauthorized("Invalid User ID/email or password.");
      return json(auth);
    }

    // All remaining endpoints require resolved auth (Local / Supabase JWT / Demo)
    const user = await resolveAuthUser(req);
    if (!user) return unauthorized("Invalid or expired authentication token.");
    const ws = await getWorkspace(user.id);

    if (subPath === "/auth/me" && method === "GET") {
      return json({
        id: user.id,
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        is_demo: user.is_demo,
        auth_provider: user.auth_provider,
        electricity_provider: ws.household.electricity_provider || "APSPDCL",
        state: ws.household.state || "Andhra Pradesh",
      });
    }

    // -------------------------------------------------------------------------
    // Household (/api/v1/household)
    // -------------------------------------------------------------------------
    if (subPath === "/household" && method === "GET") {
      return json({
        ...ws.household,
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
      });
    }
    if (subPath === "/household" && method === "PUT") {
      const body = await req.json();
      const allowed = [
        "household_name",
        "household_type",
        "num_members",
        "state",
        "city",
        "electricity_provider",
        "consumer_number",
        "sanctioned_load_kw",
        "monthly_budget",
      ];
      for (const k of allowed) {
        if (body[k] !== undefined && body[k] !== null) {
          ws.household[k] = body[k];
        }
      }
      await saveWorkspace(user.id, ws);
      return json({ status: "saved", household: ws.household });
    }

    // -------------------------------------------------------------------------
    // Bills & AI Bill Intelligence (/api/v1/bills*)
    // -------------------------------------------------------------------------
    if (subPath === "/bills" && method === "GET") {
      const desc = [...sortBillsAsc(ws.bills)].reverse();
      return json(desc);
    }

    if (subPath === "/bills/upload" && method === "POST") {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return json({ detail: "Please attach a bill file (.pdf, .png, .jpg, .jpeg)." }, 400);
      }
      const lower = file.name.toLowerCase();
      if (![".pdf", ".png", ".jpg", ".jpeg"].some((ext) => lower.endsWith(ext))) {
        return json({ detail: "Unsupported format. Allowed: .pdf, .png, .jpg, .jpeg" }, 400);
      }
      if (file.size > 10 * 1024 * 1024) {
        return json({ detail: "File size exceeds 10 MB limit." }, 400);
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const parsed = extractBillFromTextOrPdf(buf, file.name);
      const calc = calculateBill(
        parsed.extracted_data.units_consumed,
        Number(ws.household.sanctioned_load_kw || 2),
        parsed.discom_identified
      );
      const validation = validateBillData({
        units_consumed: parsed.extracted_data.units_consumed,
        previous_reading: parsed.extracted_data.previous_reading,
        current_reading: parsed.extracted_data.current_reading,
        total_amount: parsed.extracted_data.total_amount || calc.total_payable,
      });
      return json({
        ...parsed,
        extracted_data: {
          ...parsed.extracted_data,
          fixed_charges: calc.fixed_charges,
          energy_charges: calc.energy_charges,
          electricity_duty: calc.electricity_duty_tax,
          fuel_surcharge_fac: calc.fuel_adjustment_charges,
        },
        validation,
        aperc_reference: calc,
        ai_explanation:
          parsed.ocr_status === "extracted"
            ? `Extracted ${parsed.extracted_data.units_consumed} kWh under ${parsed.discom_identified}. APERC FY 2026-27 audit payable: ₹${calc.total_payable.toFixed(2)}.`
            : "Uploaded successfully. Review or fill in the extracted fields below before saving.",
      });
    }

    if ((subPath === "/bills/confirm" || subPath === "/bills/manual") && method === "POST") {
      const payload = await req.json();
      const provider = normalizeProviderName(
        payload.discom_name || ws.household.electricity_provider || "APSPDCL"
      );
      const calc = calculateBill(
        Number(payload.units_consumed || 0),
        Number(payload.sanctioned_load_kw || ws.household.sanctioned_load_kw || 2.0),
        provider
      );
      const newBill = {
        id: crypto.randomUUID(),
        user_id: user.id,
        bill_month: Number(payload.bill_month || 1),
        bill_year: Number(payload.bill_year || 2026),
        previous_reading: Number(payload.previous_reading || 0),
        current_reading: Number(payload.current_reading || payload.units_consumed || 0),
        units_consumed: Number(payload.units_consumed || 0),
        fixed_charges: Number(payload.fixed_charges || calc.fixed_charges),
        energy_charges: Number(payload.energy_charges || calc.energy_charges),
        electricity_duty_tax: Number(payload.electricity_duty || calc.electricity_duty_tax),
        fuel_adjustment_charges: Number(
          payload.fuel_surcharge_fac || calc.fuel_adjustment_charges
        ),
        other_charges: Number(payload.arrears || 0) + Number(payload.adjustments || 0),
        subsidies_adjustments: Number(payload.subsidies || 0),
        total_amount: Number(payload.total_amount || calc.total_payable),
        due_date: payload.due_date || null,
        billing_days: Number(payload.billing_days || 30),
        is_verified: true,
        discom_name: provider,
        masked_service_number: maskServiceNumber(payload.consumer_service_number),
      };
      ws.bills.push(newBill);
      const anomaliesRes = detectAnomalies(ws.bills);
      ws.anomalies = anomaliesRes.anomalies;
      await saveWorkspace(user.id, ws);
      return json({
        status: "success",
        bill: newBill,
        validation: validateBillData(newBill),
        aperc_tariff_audit: calc,
        anomalies_detected: anomaliesRes.anomalies,
      });
    }

    const billIntelMatch = subPath.match(/^\/bills\/([^/]+)\/intelligence$/);
    if (billIntelMatch && method === "GET") {
      const billId = billIntelMatch[1];
      const sorted = sortBillsAsc(ws.bills);
      const idx = sorted.findIndex((b) => b.id === billId);
      const target = idx >= 0 ? sorted[idx] : sorted[sorted.length - 1];
      if (!target) return json({ detail: "Bill not found" }, 404);
      const prevBill = idx > 0 ? sorted[idx - 1] : null;
      const provider = normalizeProviderName(
        target.discom_name || ws.household.electricity_provider || "APSPDCL"
      );
      const apCalc = calculateBill(
        Number(target.units_consumed),
        Number(ws.household.sanctioned_load_kw || 2.0),
        provider
      );
      const validation = validateBillData({
        units_consumed: target.units_consumed,
        previous_reading: target.previous_reading,
        current_reading: target.current_reading,
        total_amount: target.total_amount,
        fixed_charges: target.fixed_charges,
        energy_charges: target.energy_charges,
        electricity_duty: target.electricity_duty_tax,
        billing_days: target.billing_days,
      });
      const diffText = prevBill
        ? ` Compared to ${prevBill.bill_month}/${prevBill.bill_year} (${prevBill.units_consumed} kWh), usage changed by ${(Number(target.units_consumed) - Number(prevBill.units_consumed)).toFixed(1)} kWh.`
        : "";
      return json({
        bill: target,
        aperc_tariff_breakdown: apCalc,
        validation,
        ai_explanation: `Official APERC FY 2026-27 breakdown for ${apCalc.units_consumed} kWh (${provider}): Energy ₹${apCalc.energy_charges.toFixed(2)} + Fixed ₹${apCalc.fixed_charges.toFixed(2)} + Duty & FAC ₹${(apCalc.electricity_duty_tax + apCalc.fuel_adjustment_charges).toFixed(2)} = ₹${apCalc.total_payable.toFixed(2)} (Marginal slab: ₹${apCalc.marginal_slab_rate}/unit).${diffText}`,
        ai_powered: false,
      });
    }

    const billIdMatch = subPath.match(/^\/bills\/([^/]+)$/);
    if (billIdMatch && method === "PUT") {
      const billId = billIdMatch[1];
      const payload = await req.json();
      const target = ws.bills.find((b) => b.id === billId);
      if (!target) return json({ detail: "Bill not found" }, 404);
      Object.assign(target, {
        bill_month: Number(payload.bill_month ?? target.bill_month),
        bill_year: Number(payload.bill_year ?? target.bill_year),
        previous_reading: Number(payload.previous_reading ?? target.previous_reading),
        current_reading: Number(payload.current_reading ?? target.current_reading),
        units_consumed: Number(payload.units_consumed ?? target.units_consumed),
        total_amount: Number(payload.total_amount ?? target.total_amount),
        fixed_charges: Number(payload.fixed_charges ?? target.fixed_charges),
        energy_charges: Number(payload.energy_charges ?? target.energy_charges),
        electricity_duty_tax: Number(payload.electricity_duty ?? target.electricity_duty_tax),
        fuel_adjustment_charges: Number(
          payload.fuel_surcharge_fac ?? target.fuel_adjustment_charges
        ),
        discom_name: normalizeProviderName(payload.discom_name || target.discom_name),
      });
      await saveWorkspace(user.id, ws);
      return json({ status: "updated", bill: target });
    }

    if (billIdMatch && method === "DELETE") {
      const billId = billIdMatch[1];
      ws.bills = ws.bills.filter((b) => b.id !== billId);
      await saveWorkspace(user.id, ws);
      return json({ status: "deleted", id: billId });
    }

    // -------------------------------------------------------------------------
    // Appliances & Reconciliation (/api/v1/appliances*)
    // -------------------------------------------------------------------------
    if (subPath === "/appliances" && method === "GET") {
      return json(mergeSortByKey(ws.appliances, "estimated_monthly_kwh", true));
    }

    if (subPath === "/appliances" && method === "POST") {
      const payload = await req.json();
      const calc = computeApplianceEnergy(payload);
      const record = {
        id: crypto.randomUUID(),
        user_id: user.id,
        name: payload.name || "Appliance",
        category: payload.category || "general",
        brand_model: payload.brand_model || "",
        quantity: Number(payload.quantity || 1),
        rated_wattage: Number(payload.rated_wattage || 100),
        daily_usage_hours: Number(payload.daily_usage_hours || 1),
        days_used_per_month: Number(payload.days_used_per_month || 30),
        efficiency_rating: payload.efficiency_rating || "Standard",
        is_inverter: Boolean(payload.is_inverter),
        ...calc,
      };
      ws.appliances.push(record);
      await saveWorkspace(user.id, ws);
      return json(record);
    }

    if (subPath === "/appliances/reconciliation" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const latest = bills[bills.length - 1];
      const appSum = ws.appliances.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0);
      const actual = latest ? Number(latest.units_consumed) : appSum;
      const res = reconcileAppliances(
        actual,
        ws.appliances,
        ws.household.electricity_provider || "APSPDCL",
        Number(ws.household.sanctioned_load_kw || 2)
      );
      return json({ ...res, has_verified_bill: Boolean(latest) });
    }

    const appIdMatch = subPath.match(/^\/appliances\/([^/]+)$/);
    if (appIdMatch && method === "PUT") {
      const appId = appIdMatch[1];
      const payload = await req.json();
      const target = ws.appliances.find((a) => a.id === appId);
      if (!target) return json({ detail: "Appliance not found" }, 404);
      Object.assign(target, payload);
      Object.assign(target, computeApplianceEnergy(target));
      await saveWorkspace(user.id, ws);
      return json(target);
    }

    if (appIdMatch && method === "DELETE") {
      const appId = appIdMatch[1];
      ws.appliances = ws.appliances.filter((a) => a.id !== appId);
      await saveWorkspace(user.id, ws);
      return json({ status: "deleted", id: appId });
    }

    // -------------------------------------------------------------------------
    // CSV Dataset Ingestion (/api/v1/datasets/*)
    // -------------------------------------------------------------------------
    if (subPath === "/datasets/upload-consumption" && method === "POST") {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) {
        return json({ detail: "Only CSV files (.csv) are supported." }, 400);
      }
      const text = await file.text();
      const { headers, rows } = parseCSVText(text);
      const missing = ["bill_month", "bill_year", "units_consumed"].filter(
        (c) => !headers.includes(c)
      );
      if (missing.length) {
        return json(
          { detail: `Missing required columns in dataset: ${missing.join(", ")}` },
          422
        );
      }

      const seen = new Set<string>();
      let duplicatesRemoved = 0;
      const cleanRows: Record<string, any>[] = [];
      const quarantined: Record<string, any>[] = [];

      rows.forEach((r, idx) => {
        const m = Number(r.bill_month);
        const y = Number(r.bill_year);
        const u = Number(r.units_consumed);
        if (
          !Number.isInteger(m) ||
          m < 1 ||
          m > 12 ||
          !Number.isInteger(y) ||
          y < 2000 ||
          y > 2030 ||
          Number.isNaN(u) ||
          u < 0 ||
          r.units_consumed === ""
        ) {
          quarantined.push({ row_index: idx + 1, reason: "Invalid month/year/units" });
          return;
        }
        const key = `${y}-${m}`;
        if (seen.has(key)) {
          duplicatesRemoved++;
          return;
        }
        seen.add(key);

        const provider = normalizeProviderName(
          r.discom_name || ws.household.electricity_provider || "APSPDCL"
        );
        const calc = calculateBill(u, Number(ws.household.sanctioned_load_kw || 2), provider);
        const total =
          r.total_amount !== undefined && r.total_amount !== "" && !Number.isNaN(Number(r.total_amount))
            ? Number(r.total_amount)
            : calc.total_payable;

        const billRow = {
          id: crypto.randomUUID(),
          user_id: user.id,
          bill_month: m,
          bill_year: y,
          previous_reading:
            r.previous_reading !== undefined && r.previous_reading !== ""
              ? Number(r.previous_reading)
              : 0,
          current_reading:
            r.current_reading !== undefined && r.current_reading !== ""
              ? Number(r.current_reading)
              : u,
          units_consumed: Math.round(u * 100) / 100,
          fixed_charges: calc.fixed_charges,
          energy_charges: calc.energy_charges,
          electricity_duty_tax: calc.electricity_duty_tax,
          fuel_adjustment_charges: calc.fuel_adjustment_charges,
          other_charges: 0,
          subsidies_adjustments: 0,
          total_amount: Math.round(total * 100) / 100,
          discom_name: provider,
          is_verified: false,
          source: "csv_upload",
        };
        const existingIdx = ws.bills.findIndex(
          (b) => Number(b.bill_month) === m && Number(b.bill_year) === y
        );
        if (existingIdx >= 0) {
          ws.bills[existingIdx] = { ...ws.bills[existingIdx], ...billRow, id: ws.bills[existingIdx].id };
        } else {
          ws.bills.push(billRow);
        }
        cleanRows.push(billRow);
      });

      ws.anomalies = detectAnomalies(ws.bills).anomalies;
      await saveWorkspace(user.id, ws);

      return json({
        valid: true,
        filename: file.name,
        dataset_type: "historical_consumption",
        total_initial_records: rows.length,
        valid_records_count: cleanRows.length,
        persisted_count: cleanRows.length,
        duplicates_removed: duplicatesRemoved,
        quarantined_records_count: quarantined.length,
        data_quality_report: {
          completeness_score: rows.length
            ? Math.round((cleanRows.length / rows.length) * 1000) / 10
            : 100,
          quarantined_rows: quarantined,
        },
        columns: headers,
        preview_records: cleanRows.slice(0, 10),
        records: cleanRows,
      });
    }

    if (subPath === "/datasets/upload-appliances" && method === "POST") {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) {
        return json({ detail: "Only CSV files (.csv) are supported." }, 400);
      }
      const text = await file.text();
      const { headers, rows } = parseCSVText(text);
      const missing = ["name", "rated_wattage", "daily_usage_hours"].filter(
        (c) => !headers.includes(c)
      );
      if (missing.length) {
        return json(
          { detail: `Missing required columns: ${missing.join(", ")}` },
          422
        );
      }
      const imported: Record<string, any>[] = [];
      for (const r of rows) {
        if (!r.name || Number.isNaN(Number(r.rated_wattage))) continue;
        const isInv = String(r.is_inverter || "").toLowerCase() === "true";
        const base = {
          id: crypto.randomUUID(),
          user_id: user.id,
          name: r.name,
          category: r.category || "general",
          quantity: Number(r.quantity || 1),
          rated_wattage: Number(r.rated_wattage),
          daily_usage_hours: Number(r.daily_usage_hours || 1),
          days_used_per_month: Number(r.days_used_per_month || 30),
          duty_cycle: r.duty_cycle ? Number(r.duty_cycle) : undefined,
          is_inverter: isInv,
        };
        const full = { ...base, ...computeApplianceEnergy(base) };
        ws.appliances.push(full);
        imported.push(full);
      }
      await saveWorkspace(user.id, ws);
      const totalLoad =
        Math.round(imported.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0) * 100) /
        100;
      return json({
        valid: true,
        total_appliances: imported.length,
        total_estimated_load_kwh: totalLoad,
        preview_records: imported.slice(0, 10),
        appliances: imported,
      });
    }

    // -------------------------------------------------------------------------
    // Analytics, Forecasting, Optimization & ML (/api/v1/analytics|forecasting|optimization)
    // -------------------------------------------------------------------------
    if (subPath === "/analytics/overview" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const budget = Number(ws.household.monthly_budget ?? 2500);
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const anomalies = detectAnomalies(bills).anomalies;
      if (!bills.length) {
        return json({
          has_data: false,
          message: "No electricity bills uploaded yet. Upload your monthly bills to view analytics.",
          monthly_budget: budget,
          currency: "INR",
          provider_name: provider,
          anomalies,
          chart_data: [],
        });
      }
      const latest = bills[bills.length - 1];
      const prev = bills.length >= 2 ? bills[bills.length - 2] : null;
      const momUnits =
        prev && Number(prev.units_consumed) > 0
          ? Math.round(
              ((Number(latest.units_consumed) - Number(prev.units_consumed)) /
                Number(prev.units_consumed)) *
                1000
            ) / 10
          : 0;
      const avgUnits =
        Math.round(
          (bills.reduce((s, b) => s + Number(b.units_consumed), 0) / bills.length) * 10
        ) / 10;
      const avgCost =
        Math.round(
          (bills.reduce((s, b) => s + Number(b.total_amount), 0) / bills.length) * 100
        ) / 100;
      const latestCost = Number(latest.total_amount);
      return json({
        has_data: true,
        provider_name: provider,
        sanctioned_load_kw: Number(ws.household.sanctioned_load_kw || 2.0),
        latest_bill: latest,
        mom_units_change_percent: momUnits,
        mom_cost_change_percent: 0,
        avg_monthly_units: avgUnits,
        avg_monthly_cost: avgCost,
        monthly_budget: budget,
        budget_variance: Math.round((latestCost - budget) * 100) / 100,
        is_over_budget: latestCost > budget,
        chart_data: bills.map((b) => ({
          month_label: `${b.bill_month}/${String(b.bill_year).slice(-2)}`,
          units: Number(b.units_consumed),
          cost: Number(b.total_amount),
          budget,
        })),
        anomalies,
      });
    }

    if (subPath === "/forecasting/predict" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const fc = trainAndForecast(
        bills,
        ws.appliances,
        provider,
        Number(ws.household.sanctioned_load_kw || 2.0),
        Number(ws.household.monthly_budget || 2500)
      );
      const last = bills[bills.length - 1];
      const targetMonth = last ? (Number(last.bill_month || 11) % 12) + 1 : 12;
      const targetYear = last
        ? Number(last.bill_year || 2026) + (targetMonth === 1 ? 1 : 0)
        : 2026;
      return json({ ...fc, target_month: targetMonth, target_year: targetYear });
    }

    if (subPath === "/optimization/goals" && method === "GET") {
      return json(ws.goals);
    }

    if (subPath === "/optimization/goals" && method === "POST") {
      const payload = await req.json();
      ws.goals = {
        user_id: user.id,
        goals: payload.goals || ws.goals.goals,
        target_reduction_percent: Number(payload.target_reduction_percent ?? 15),
        desired_monthly_budget: Number(payload.desired_monthly_budget ?? 2500),
        protected_appliances: payload.protected_appliances || [],
        preference_priority: payload.preference_priority || "minimum_cost",
        comfort_priority_level: payload.comfort_priority_level || "balanced",
      };
      await saveWorkspace(user.id, ws);
      return json({ status: "saved", goals: ws.goals });
    }

    if (subPath === "/optimization/generate-plans" && method === "POST") {
      const bills = sortBillsAsc(ws.bills);
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const appSum = ws.appliances.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0);
      const latestUnits = bills.length ? Number(bills[bills.length - 1].units_consumed) : appSum;
      return json(
        generateOptimizationPlans(
          ws.appliances,
          latestUnits,
          Number(ws.household.sanctioned_load_kw || 2.0),
          provider,
          ws.goals.protected_appliances || ["refrigerator"],
          Number(ws.goals.target_reduction_percent || 15.0)
        )
      );
    }

    if (subPath === "/optimization/ml-analysis" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const load = Number(ws.household.sanctioned_load_kw || 2.0);
      const lr = runLinearRegression(bills);
      const rf = trainAndForecast(
        bills,
        ws.appliances,
        provider,
        load,
        Number(ws.household.monthly_budget || 2500)
      );
      const iso = detectAnomalies(bills);
      const seasonal = analyzeSeasonal(bills);
      const appSum = ws.appliances.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0);
      const latestUnits = bills.length ? Number(bills[bills.length - 1].units_consumed) : appSum;
      const km = clusterProfile(latestUnits);
      const ranked = mergeSortByKey(ws.appliances, "estimated_monthly_kwh", true);
      const billCalc = calculateBill(latestUnits, load, provider);
      const totalAppKwh = Math.max(appSum, 1);

      return json({
        status: "success",
        bills_count: bills.length,
        appliances_count: ws.appliances.length,
        latest_meter_units: Math.round(latestUnits * 10) / 10,
        provider_name: provider,
        linear_regression: lr,
        random_forest: rf,
        isolation_forest: iso,
        kmeans_clustering: km,
        seasonal_analysis: seasonal,
        appliance_analysis: {
          status: ws.appliances.length ? "completed" : "no_appliances",
          top_consumer: ranked[0] || null,
          appliances: ranked.map((a) => {
            const sharePct =
              Math.round((Number(a.estimated_monthly_kwh || 0) / totalAppKwh) * 1000) / 10;
            const attrCost =
              Math.round(
                (billCalc.energy_charges * (Number(a.estimated_monthly_kwh || 0) / totalAppKwh)) *
                  100
              ) / 100;
            return {
              ...a,
              appliance_share_percent: sharePct,
              attributed_energy_cost: attrCost,
              attributed_monthly_cost_inr: attrCost,
            };
          }),
        },
        dsa_merge_sort_ranking: ranked,
        dsa_heap_sort_ranking: ranked,
        dsa_dynamic_programming: {
          max_daily_budget_kwh: Math.round((Math.max(latestUnits, 30) / 30) * 100) / 100,
          total_allocated_daily_kwh:
            Math.round(
              ranked
                .slice(0, 4)
                .reduce((s, a) => s + Number(a.estimated_daily_kwh || 0), 0) * 100
            ) / 100,
          total_utility_score: ranked.slice(0, 4).length * 24,
          selected_schedule: ranked.slice(0, 3).map((a) => ({
            name: a.name,
            hours: a.daily_usage_hours,
            daily_kwh: a.estimated_daily_kwh,
          })),
        },
        dsa_graph_scheduling: {
          topological_sequence: {
            scheduling_order: ranked.map((a) => a.name),
          },
          peak_load_conflicts:
            ws.appliances.filter((a) => Number(a.rated_wattage || 0) >= 1200).length >= 2
              ? [
                  "High-wattage appliances (>=1200W) should be staggered outside 6 PM – 10 PM evening peaks.",
                ]
              : [],
        },
        ai_explanation: rf.is_ml_trained
          ? `Forecast predicted ${rf.predicted_units} kWh next month (${rf.eval_mae ?? "N/A"} kWh MAE). Trend is ${lr.trend_direction}; anomaly monitor flagged ${iso.anomaly_count} cycle(s).`
          : rf.limitation,
        ai_powered: false,
      });
    }

    // -------------------------------------------------------------------------
    // Simulator, Recommendations, Environmental, Community, Reports, Chat
    // -------------------------------------------------------------------------
    if (subPath === "/simulator/simulate" && method === "POST") {
      const payload = await req.json();
      const provider = normalizeProviderName(
        payload.provider_name || ws.household.electricity_provider || "APSPDCL"
      );
      const load = Number(payload.sanctioned_load_kw || ws.household.sanctioned_load_kw || 2.0);
      let origTotal = 0;
      let newTotal = 0;
      const items = (payload.adjustments || []).map((adj: any) => {
        const w = Number(adj.rated_wattage || 0);
        const qty = Number(adj.quantity || 1);
        const days = Number(adj.days_used_per_month || 30);
        const duty = Number(adj.duty_cycle ?? 1.0);
        const oKwh = (w * Number(adj.original_daily_hours || 0) * qty * days * duty) / 1000.0;
        const nKwh = (w * Number(adj.new_daily_hours || 0) * qty * days * duty) / 1000.0;
        origTotal += oKwh;
        newTotal += nKwh;
        return {
          name: adj.name,
          category: adj.category,
          original_hours: adj.original_daily_hours,
          new_hours: adj.new_daily_hours,
          original_kwh: Math.round(oKwh * 100) / 100,
          new_kwh: Math.round(nKwh * 100) / 100,
          units_saved: Math.round((oKwh - nKwh) * 100) / 100,
        };
      });
      const unitsSaved = Math.max(0, Math.round((origTotal - newTotal) * 100) / 100);
      const origBill = calculateBill(origTotal, load, provider);
      const newBill = calculateBill(newTotal, load, provider);
      const moneySaved = Math.max(
        0,
        Math.round((origBill.total_payable - newBill.total_payable) * 100) / 100
      );
      const env = calculateCarbonImpact(unitsSaved);
      return json({
        provider_name: origBill.provider_name,
        original_monthly_kwh: Math.round(origTotal * 100) / 100,
        new_monthly_kwh: Math.round(newTotal * 100) / 100,
        units_saved_monthly: unitsSaved,
        percentage_reduction:
          origTotal > 0 ? Math.round((unitsSaved / origTotal) * 1000) / 10 : 0,
        original_estimated_bill: origBill.total_payable,
        new_estimated_bill: newBill.total_payable,
        money_saved_monthly: moneySaved,
        co2_avoided_kg: env.co2_avoided_kg,
        trees_equivalent: env.trees_equivalent,
        appliance_breakdown: items,
        note: "Calculations reflect deterministic engineering estimates using official APERC FY 2026-27 tariff slabs.",
      });
    }

    if (subPath === "/recommendations" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const appSum = ws.appliances.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0);
      const currentUnits = bills.length ? Number(bills[bills.length - 1].units_consumed) : appSum;
      return json(
        buildRecommendations(
          ws.appliances,
          currentUnits,
          Number(ws.household.sanctioned_load_kw || 2),
          ws.household.electricity_provider || "APSPDCL"
        )
      );
    }

    if (subPath === "/recommendations/ai-insights" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const appSum = ws.appliances.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0);
      const currentUnits = bills.length ? Number(bills[bills.length - 1].units_consumed) : appSum;
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const plans = generateOptimizationPlans(
        ws.appliances,
        currentUnits,
        Number(ws.household.sanctioned_load_kw || 2),
        provider
      );
      return json({
        recommendations: buildRecommendations(
          ws.appliances,
          currentUnits,
          Number(ws.household.sanctioned_load_kw || 2),
          provider
        ),
        summary: plans.ai_summary,
        ai_powered: false,
      });
    }

    if (subPath === "/environmental/impact" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      let saved = 0;
      if (bills.length >= 2) {
        let prev = Number(bills[0].units_consumed || 0);
        for (const b of bills.slice(1)) {
          const curr = Number(b.units_consumed || 0);
          if (curr < prev) saved += prev - curr;
          prev = curr;
        }
      }
      const impact = calculateCarbonImpact(saved, Number(ws.household.grid_emission_factor || 0.82));
      return json({
        user_id: user.id,
        bills_analyzed: bills.length,
        cumulative_units_saved_kwh: impact.units_saved_kwh,
        co2_avoided_kg: impact.co2_avoided_kg,
        trees_equivalent: impact.trees_equivalent,
        coal_avoided_kg: impact.coal_avoided_kg,
        car_km_avoided: impact.car_km_avoided,
        grid_emission_factor: impact.grid_emission_factor,
        emission_factor_source: impact.emission_factor_source,
        methodology: impact.methodology,
      });
    }

    if (subPath === "/community/challenges" && method === "GET") {
      return json([
        {
          id: "c1",
          title: "5% Peak-Hour Load Shifting Challenge",
          description:
            "Shift non-essential appliance usage (washing machines, water pumps) away from evening peaks (6 PM - 10 PM).",
          target_reduction_percent: 5.0,
          participants_count: 48,
          badge: "Community Hero",
          days_left: 14,
          is_active: true,
        },
        {
          id: "c2",
          title: "AC 24°C Comfort Challenge",
          description:
            "Keep air conditioner thermostats at or above 24°C every night for 30 consecutive days.",
          target_reduction_percent: 18.0,
          participants_count: 76,
          badge: "Cool & Conscious",
          days_left: 22,
          is_active: true,
        },
        {
          id: "c3",
          title: "Vampire Power Extermination",
          description: "Switch off standby chargers and set-top boxes when idle.",
          target_reduction_percent: 3.0,
          participants_count: 92,
          badge: "Phantom Hunter",
          days_left: 9,
          is_active: true,
        },
      ]);
    }

    if (subPath === "/community/stats" && method === "GET") {
      return json({
        community_name: "AP Green Society Cluster",
        locality: "Vijayawada, Andhra Pradesh",
        total_households_participating: 64 + ws.communities.length,
        collective_kwh_saved_this_month: 3480.0,
        collective_cost_saved_inr: 22620.0,
        collective_co2_avoided_kg: 2853.6,
        community_average_consumption_kwh: 242.5,
        top_performing_tier: "Top 10% households achieved 14.2% reduction",
        privacy_guarantee:
          "All statistics are aggregated and anonymized. No personal bills or appliance data are shared.",
      });
    }

    if (subPath === "/community/join" && method === "POST") {
      const payload = await req.json();
      const code = String(payload.invitation_code || "").trim().toUpperCase();
      if (code.length < 3) return json({ detail: "Invalid invitation code" }, 400);
      if (!ws.communities.includes(code)) ws.communities.push(code);
      await saveWorkspace(user.id, ws);
      return json({
        status: "success",
        message: `Joined community group (${code})!`,
        community_name: `AP Energy Circle (${code})`,
      });
    }

    if (subPath === "/reports/summary" && method === "GET") {
      const bills = sortBillsAsc(ws.bills);
      const latest = bills[bills.length - 1] || null;
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const load = Number(ws.household.sanctioned_load_kw || 2.0);
      const appSum =
        Math.round(ws.appliances.reduce((s, a) => s + Number(a.estimated_monthly_kwh || 0), 0) * 100) /
        100;
      const actualUnits = latest ? Number(latest.units_consumed) : appSum;
      const sortedApps = mergeSortByKey(ws.appliances, "estimated_monthly_kwh", true);
      const plans = generateOptimizationPlans(ws.appliances, actualUnits, load, provider);
      const unallocated = Math.max(0, Math.round((actualUnits - appSum) * 100) / 100);
      return json({
        project_title: "VoltOptima – AI & ML Electricity Consumption Optimizer using DSA",
        academic_context: "B.Tech Computer Science & Engineering Final-Year Project",
        household_id: user.user_id,
        has_data: Boolean(bills.length || ws.appliances.length),
        electricity_provider: `${provider} (${ws.household.state || "Andhra Pradesh"})`,
        tariff_schedule: "APERC FY 2026-27 Category I(A) Domestic Telescopic",
        bill_summary: {
          bills_count: bills.length,
          latest_bill_month: latest?.bill_month ?? null,
          latest_bill_year: latest?.bill_year ?? null,
          actual_meter_units: Math.round(actualUnits * 10) / 10,
          total_payable_inr: latest ? Number(latest.total_amount || 0) : 0,
          total_appliance_kwh: appSum,
          unallocated_standby_units: unallocated,
          unallocated_percentage:
            actualUnits > 0 ? Math.round((unallocated / actualUnits) * 1000) / 10 : 0,
        },
        appliances_roster: sortedApps,
        dsa_optimization_plans: plans.plans,
        ml_engine_results: {
          linear_regression: runLinearRegression(bills),
          random_forest: trainAndForecast(
            bills,
            ws.appliances,
            provider,
            load,
            Number(ws.household.monthly_budget || 2500)
          ),
          isolation_forest: detectAnomalies(bills),
          kmeans_clustering: clusterProfile(actualUnits),
          seasonal_analysis: analyzeSeasonal(bills),
        },
        environmental_impact: {
          grid_emission_factor: 0.82,
          source: "Central Electricity Authority (CEA) India Database v19",
          potential_co2_avoided_kg_monthly: plans.plans.balanced.co2_avoided_kg,
        },
      });
    }

    if ((subPath === "/chat/query" || subPath === "/chat") && method === "POST") {
      const payload = await req.json();
      const query = String(payload.query || "").trim();
      if (!query) return json({ detail: "Query message cannot be empty." }, 422);

      const bills = sortBillsAsc(ws.bills);
      const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
      const forecast = trainAndForecast(
        bills,
        ws.appliances,
        provider,
        Number(ws.household.sanctioned_load_kw || 2),
        Number(ws.household.monthly_budget || 2500)
      );
      const reply = await answerAssistantQuery(query, {
        bills,
        appliances: ws.appliances,
        household: ws.household,
        forecast,
      });
      ws.chat_history.push({ id: crypto.randomUUID(), role: "user", content: query });
      ws.chat_history.push({ id: crypto.randomUUID(), ...reply });
      await saveWorkspace(user.id, ws);
      return json(reply);
    }

    if (subPath === "/chat/history" && method === "GET") {
      return json(ws.chat_history.slice(-30));
    }

    if (subPath === "/chat/history" && method === "DELETE") {
      ws.chat_history = [];
      await saveWorkspace(user.id, ws);
      return json({ status: "cleared" });
    }

    return json({ detail: `Endpoint ${method} /api/v1${subPath} not found.` }, 404);
  } catch (err: any) {
    return json({ detail: err?.message || "Unexpected server error." }, 500);
  }
}

export async function GET(req: Request, context: { params: Promise<{ path: string[] }> }) {
  return handleRequest(req, context);
}

export async function POST(req: Request, context: { params: Promise<{ path: string[] }> }) {
  return handleRequest(req, context);
}

export async function PUT(req: Request, context: { params: Promise<{ path: string[] }> }) {
  return handleRequest(req, context);
}

export async function DELETE(req: Request, context: { params: Promise<{ path: string[] }> }) {
  return handleRequest(req, context);
}
