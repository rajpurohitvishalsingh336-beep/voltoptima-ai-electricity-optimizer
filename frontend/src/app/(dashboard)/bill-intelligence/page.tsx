"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatCurrency, formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";

export default function BillIntelligencePage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<any>(null);
  const [bills, setBills] = useState<any[]>([]);
  const [selectedBillId, setSelectedBillId] = useState<string>("");
  const [intel, setIntel] = useState<any>(null);
  const [loadingIntel, setLoadingIntel] = useState(false);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [anData, billData] = await Promise.all([
          api.getAnalyticsOverview(),
          api.getBills(),
        ]);
        setAnalytics(anData);
        const list = billData || [];
        setBills(list);
        if (list.length > 0) {
          setSelectedBillId(list[0].id);
        }
      } catch (err: any) {
        toast.error(err?.message || "Failed to load bill intelligence.");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [toast]);

  useEffect(() => {
    if (!selectedBillId) return;
    async function loadIntel() {
      setLoadingIntel(true);
      try {
        const res = await api.getBillIntelligence(selectedBillId);
        setIntel(res);
      } catch (err: any) {
        toast.error(err?.message || "Failed to run APERC bill audit.");
      } finally {
        setLoadingIntel(false);
      }
    }
    loadIntel();
  }, [selectedBillId, toast]);

  const activeBill = intel?.bill || analytics?.latest_bill;
  const anomalies = analytics?.anomalies || [];
  const dailyAvg = activeBill
    ? (Number(activeBill.units_consumed) / Math.max(Number(activeBill.billing_days || 30), 1)).toFixed(2)
    : "0.00";
  const aperc = intel?.aperc_tariff_breakdown;
  const validation = intel?.validation;

  return (
    <div className="space-y-6">
      <Navbar
        title="AI Bill Intelligence & APERC Tariff Verification"
        subtitle="Official APERC FY 2026-27 Category I(A) telescopic slab audit, math checks & AI bill explanations"
      />

      {loading ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-600">Loading Bill Intelligence...</p>
        </div>
      ) : (
        <>
          {/* Bill Selector */}
          {bills.length > 0 ? (
            <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs">
                <span className="font-bold text-slate-900 block">Select Billing Cycle for APERC Audit</span>
                <span className="text-slate-500">
                  Service No: {activeBill?.masked_service_number || "N/A"} • DISCOM:{" "}
                  {activeBill?.discom_name || "APSPDCL"}
                </span>
              </div>
              <select
                value={selectedBillId}
                onChange={(e) => setSelectedBillId(e.target.value)}
                className="px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
              >
                {bills.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bill_month}/{b.bill_year} — {b.units_consumed} kWh (₹{b.total_amount})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800">No Bills Uploaded Yet</p>
              <p className="text-xs text-slate-500">
                Upload an Andhra Pradesh electricity bill to run APERC telescopic slab audit and AI explanations.
              </p>
              <Link
                href="/upload"
                className="inline-block px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                Upload Bill Now
              </Link>
            </div>
          )}

          {/* Top Highlight Cards */}
          {activeBill && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Verified Units Consumed
                </span>
                <div className="text-2xl font-black text-slate-900">
                  {formatKWh(activeBill.units_consumed)}
                </div>
                <p className="text-xs text-slate-500">
                  Billing Period: {activeBill.bill_month}/{activeBill.bill_year}
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Daily Average Consumption
                </span>
                <div className="text-2xl font-black text-emerald-600">{dailyAvg} kWh / day</div>
                <p className="text-xs text-slate-500">
                  Normalized across {activeBill.billing_days || 30} days
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Math &amp; Tariff Validation
                </span>
                <div
                  className={`flex items-center gap-2 font-bold text-lg ${
                    validation?.is_valid === false ? "text-rose-600" : "text-emerald-600"
                  }`}
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>
                    {validation?.is_valid === false ? "Discrepancy Flagged" : "APERC FY 2026-27 Audited"}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Computed APERC Total:{" "}
                  {aperc ? formatCurrency(aperc.total_payable) : "Calculating..."}
                </p>
              </div>
            </div>
          )}

          {/* Live AI Explanation + Slab Breakdown */}
          {intel && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <h3 className="font-bold text-sm text-slate-900">AI Bill Component Explanation</h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    {intel.ai_powered ? "OpenAI Responses API" : "APERC Deterministic Audit"}
                  </span>
                </div>
                {loadingIntel ? (
                  <p className="text-xs text-slate-400">Analyzing bill components...</p>
                ) : (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {intel.ai_explanation}
                  </p>
                )}
                {validation?.warnings?.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                    {validation.warnings.map((w: string, idx: number) => (
                      <p key={idx}>• {w}</p>
                    ))}
                  </div>
                )}
              </div>

              {aperc && (
                <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                  <h3 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-3">
                    Slab-by-Slab APERC Breakdown ({aperc.provider_name})
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 font-semibold">
                        <tr>
                          <th className="p-2">Slab (Units)</th>
                          <th className="p-2">Units</th>
                          <th className="p-2">Rate</th>
                          <th className="p-2 text-right">Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {aperc.slab_breakdown.map((s: any, idx: number) => (
                          <tr key={idx}>
                            <td className="p-2 font-medium">{s.slab_range}</td>
                            <td className="p-2">{s.units} kWh</td>
                            <td className="p-2">₹{s.rate.toFixed(2)}</td>
                            <td className="p-2 text-right font-bold">₹{s.cost.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-slate-600 border-t border-slate-100">
                    <span>Customer Charge: <strong>₹{aperc.fixed_charges}</strong></span>
                    <span>AP Duty (₹0.06/u): <strong>₹{aperc.electricity_duty_tax}</strong></span>
                    <span>Fuel Surcharge: <strong>₹{aperc.fuel_adjustment_charges}</strong></span>
                    <span className="text-emerald-700 font-bold">
                      APERC Total: ₹{aperc.total_payable}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Official APERC Reference Grid */}
          <div className="p-6 rounded-2xl bg-slate-900 text-white shadow-xl space-y-4 border border-slate-800">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Calculator className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">
                  Official APERC FY 2026-27 Category I(A) Domestic Telescopic Slabs
                </h3>
                <p className="text-xs text-slate-400">
                  Authoritative Reference (APSPDCL / APCPDCL / APEPDCL)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                ["0–30 units", "₹1.90"],
                ["31–75 units", "₹3.00"],
                ["76–125 units", "₹4.50"],
                ["126–225 units", "₹6.00"],
                ["226–400 units", "₹8.75"],
                ["> 400 units", "₹9.75"],
              ].map(([range, rate]) => (
                <div key={range} className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1">
                  <span className="text-slate-400 block text-[11px] font-semibold">{range}</span>
                  <span className="text-emerald-400 font-black text-base">{rate}</span>
                  <span className="text-[10px] text-slate-400 block">per unit</span>
                </div>
              ))}
            </div>
          </div>

          {/* Anomalies */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">Statistical Anomaly Detection</h3>
                <p className="text-xs text-slate-500">Evaluated via IQR, Z-Score &amp; Slab Progression checks</p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {anomalies.length} Flagged Events
              </span>
            </div>

            {anomalies.length > 0 ? (
              <div className="space-y-3">
                {anomalies.map((a: any, idx: number) => (
                  <div
                    key={a.id || idx}
                    className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 flex items-start gap-3.5"
                  >
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-amber-900 text-sm uppercase tracking-wide">
                          {String(a.anomaly_type || "anomaly").replace(/_/g, " ")}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200/60 text-amber-800">
                          {a.statistical_method}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 uppercase">
                          {a.severity}
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{a.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="font-semibold text-slate-700">No Statistical Anomalies Detected</p>
                <p>Recorded bills fall within normal historical variance boundaries.</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
