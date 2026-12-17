"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { FileText, Printer, ShieldCheck, Zap } from "lucide-react";

export default function ReportsPage() {
  const toast = useToast();
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadReport() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await api.getReportData();
        setReport(data);
      } catch (err: any) {
        const msg = err?.message || "Failed to compile final report.";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    }
    loadReport();
  }, [toast]);

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const bill = report?.bill_summary || {};
  const appliances = report?.appliances_roster || [];
  const plans = report?.dsa_optimization_plans || {};
  const ml = report?.ml_engine_results || {};
  const env = report?.environmental_impact || {};
  const lr = ml.linear_regression || {};
  const rf = ml.random_forest || {};
  const iso = ml.isolation_forest || {};
  const km = ml.kmeans_clustering || {};

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <Navbar
          title="Final Analysis & Engineering Report"
          subtitle="Comprehensive technical dossier: APERC tariffs, ML predictions, DSA algorithms & savings plans"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs mt-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Engineering Analysis Dossier</h2>
              <p className="text-xs text-slate-500">
                Generated strictly from your live bills, appliance roster, ML evaluations &amp; DSA plans
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            disabled={!report}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save as PDF</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-16 rounded-3xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-700">Compiling Technical Report...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-8 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {errorMsg}
        </div>
      ) : (
        <div className="bg-white p-6 sm:p-10 rounded-3xl border border-slate-200 shadow-lg text-slate-900 space-y-8 print:border-none print:shadow-none print:p-0 print:space-y-6">
          <div className="border-b-2 border-slate-900 pb-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-600 font-extrabold text-sm uppercase tracking-wider">
                <Zap className="w-5 h-5 fill-emerald-600" />
                <span>VoltOptima Energy Intelligence Platform</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Electricity Consumption Optimization Analysis Report
              </h1>
              <p className="text-xs font-semibold text-slate-600">{report?.academic_context}</p>
            </div>

            <div className="sm:text-right text-xs text-slate-500 space-y-1 sm:border-l sm:border-slate-200 sm:pl-6">
              <p>
                DISCOM: <strong className="text-slate-900">{report?.electricity_provider}</strong>
              </p>
              <p>
                Tariff Order: <strong className="text-slate-900">{report?.tariff_schedule}</strong>
              </p>
              <p>
                Bills Analyzed: <strong className="text-slate-900">{bill.bills_count ?? 0}</strong>
              </p>
              <p>
                Generated:{" "}
                <strong className="text-slate-900">
                  {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                </strong>
              </p>
            </div>
          </div>

          {/* Section 1 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                1
              </span>
              <h2 className="text-base font-bold text-slate-900">Verified Bill &amp; Reconciliation Summary</h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">Latest Period</span>
                <strong className="text-slate-900 text-sm">
                  {bill.latest_bill_month ? `${bill.latest_bill_month}/${bill.latest_bill_year}` : "No bills yet"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Actual Meter Units</span>
                <strong className="text-emerald-700 text-sm font-black">{bill.actual_meter_units ?? 0} kWh</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Total Bill Payable</span>
                <strong className="text-slate-900 text-sm font-black">
                  {formatCurrency(bill.total_payable_inr ?? 0)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Unallocated Standby</span>
                <strong className="text-amber-700 text-sm font-black">
                  {bill.unallocated_standby_units ?? 0} kWh ({bill.unallocated_percentage ?? 0}%)
                </strong>
              </div>
            </div>
          </div>

          {/* Section 2: Appliances */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                2
              </span>
              <h2 className="text-base font-bold text-slate-900">Appliance Inventory (DSA Merge Sort)</h2>
            </div>

            {appliances.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Rank</th>
                      <th className="py-2.5 px-3">Appliance</th>
                      <th className="py-2.5 px-3">Power</th>
                      <th className="py-2.5 px-3">Daily Hours</th>
                      <th className="py-2.5 px-3 text-right">Est. Monthly kWh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appliances.map((app: any, idx: number) => (
                      <tr key={app.id || idx}>
                        <td className="py-2 px-3 font-bold">#{idx + 1}</td>
                        <td className="py-2 px-3 font-semibold">{app.name}</td>
                        <td className="py-2 px-3 font-mono">{app.rated_wattage} W</td>
                        <td className="py-2 px-3">{app.daily_usage_hours} hrs</td>
                        <td className="py-2 px-3 text-right font-mono font-bold">
                          {app.estimated_monthly_kwh} kWh
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No appliances registered for this household.</p>
            )}
          </div>

          {/* Section 3: ML Evaluation */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                3
              </span>
              <h2 className="text-base font-bold text-slate-900">Machine Learning Diagnostics</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <strong className="text-slate-900 block">1. OLS Linear Regression</strong>
                <p>
                  Status: <strong>{lr.status}</strong> • R²:{" "}
                  <strong>{lr.r2_score !== null && lr.r2_score !== undefined ? lr.r2_score : "N/A"}</strong>
                </p>
                <p>
                  Next Month Projection:{" "}
                  <strong>
                    {lr.predicted_next_month_units !== null && lr.predicted_next_month_units !== undefined
                      ? `${lr.predicted_next_month_units} kWh`
                      : "Insufficient data"}
                  </strong>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <strong className="text-slate-900 block">2. Random Forest Regressor</strong>
                <p>
                  Prediction: <strong>{rf.predicted_units ?? 0} kWh</strong> ({rf.lower_bound_units ?? 0} –{" "}
                  {rf.upper_bound_units ?? 0} kWh)
                </p>
                <p>
                  MAE:{" "}
                  <strong>
                    {rf.evaluation_metrics?.mae !== null && rf.evaluation_metrics?.mae !== undefined
                      ? `${rf.evaluation_metrics.mae} kWh`
                      : "N/A"}
                  </strong>{" "}
                  • RMSE:{" "}
                  <strong>
                    {rf.evaluation_metrics?.rmse !== null && rf.evaluation_metrics?.rmse !== undefined
                      ? `${rf.evaluation_metrics.rmse} kWh`
                      : "N/A"}
                  </strong>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <strong className="text-slate-900 block">3. Isolation Forest</strong>
                <p>
                  Status: <strong>{iso.status}</strong> • Records: <strong>{iso.total_records_analyzed ?? 0}</strong> •
                  Outliers: <strong>{iso.anomaly_count ?? 0}</strong>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <strong className="text-slate-900 block">4. K-Means Clustering (k=3)</strong>
                <p>
                  Assigned Cluster: <strong>{km.assigned_cluster || "N/A"}</strong>
                </p>
                <p>
                  Centroids:{" "}
                  <strong>
                    {(km.cluster_centroids || []).map((c: number) => `${c} kWh`).join(", ") || "N/A"}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: Optimization Plans */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                4
              </span>
              <h2 className="text-base font-bold text-slate-900">DSA Optimization Plans (APERC Telescopic)</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              {(["easy", "balanced", "maximum"] as const).map((tier) => {
                const p = plans[tier];
                if (!p) return null;
                return (
                  <div
                    key={tier}
                    className={`p-4 rounded-xl border space-y-1.5 ${
                      tier === "balanced" ? "border-emerald-500 bg-emerald-50/40" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <h3 className="font-bold text-slate-900">{p.plan_name}</h3>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                        {p.percentage_saved}%
                      </span>
                    </div>
                    <div className="text-lg font-black text-emerald-700">
                      Save {formatCurrency(p.monthly_money_saved_rs)}/mo
                    </div>
                    <p className="text-slate-600">
                      Energy Saved: <strong>{p.monthly_kwh_saved} kWh</strong> • CO₂: <strong>{p.co2_avoided_kg} kg</strong>
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row justify-between items-center text-xs text-slate-500 gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>CEA Emission Factor: {env.grid_emission_factor} kg CO₂/kWh ({env.source})</span>
            </div>
            <span>Balanced Plan CO₂ Avoidance: {env.potential_co2_avoided_kg_monthly ?? 0} kg/mo</span>
          </div>
        </div>
      )}
    </div>
  );
}
