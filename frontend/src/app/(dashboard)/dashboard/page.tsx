"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { useToast } from "@/components/toast-provider";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileText,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Link from "next/link";

const PALETTE = ["#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#64748b"];

export default function DashboardPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [forecast, setForecast] = useState<any>(null);
  const [appliances, setAppliances] = useState<any[]>([]);
  const [reconciliation, setReconciliation] = useState<any>(null);
  const [optimizationPlans, setOptimizationPlans] = useState<any>(null);
  const [aiPlanSummary, setAiPlanSummary] = useState<string | null>(null);
  const [mlData, setMlData] = useState<any>(null);
  const [selectedPlanTier, setSelectedPlanTier] = useState<"easy" | "balanced" | "maximum">("balanced");

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [analyticsData, forecastData, appData, reconData, plansData, mlSummary] = await Promise.all([
        api.getAnalyticsOverview(),
        api.getForecast(),
        api.getAppliances(),
        api.getReconciliation(),
        api.generateOptimizationPlans(),
        api.getMLAnalysis(),
      ]);
      setAnalytics(analyticsData);
      setForecast(forecastData);
      setAppliances(appData || []);
      setReconciliation(reconData);
      setOptimizationPlans(plansData?.plans || null);
      setAiPlanSummary(plansData?.ai_summary || null);
      setMlData(mlSummary);
    } catch (e: any) {
      const msg = e?.message || "Failed to connect to VoltOptima backend API.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const hasBills = Boolean(analytics?.has_data);
  const latestUnits = hasBills ? Number(analytics.latest_bill?.units_consumed ?? 0) : 0;
  const latestCost = hasBills ? Number(analytics.latest_bill?.total_amount ?? 0) : 0;
  const budget = Number(analytics?.monthly_budget ?? 2500);
  const momUnitsPct = Number(analytics?.mom_units_change_percent ?? 0);
  const anomalies = analytics?.anomalies ?? [];
  const provider = analytics?.provider_name || "APSPDCL";

  // Chart 1: Historical Monthly Series + Predicted Next Month
  const historySeries = (analytics?.chart_data || []).map((b: any) => ({
    name: b.month_label,
    units: b.units,
    cost: b.cost,
  }));
  if (forecast?.predicted_units > 0 && historySeries.length > 0) {
    const tLabel =
      forecast.target_month && forecast.target_year
        ? `${forecast.target_month}/${String(forecast.target_year).slice(-2)} (Pred)`
        : "Next (Pred)";
    historySeries.push({
      name: tLabel,
      units: forecast.predicted_units,
      cost: forecast.predicted_bill_amount,
    });
  }

  // Chart 2: Appliance-wise kWh
  const applianceBarData = appliances
    .map((a: any) => ({
      name: a.name.split(" ").slice(0, 2).join(" "),
      fullName: a.name,
      kwh: Number(a.estimated_monthly_kwh || 0),
    }))
    .sort((a, b) => b.kwh - a.kwh);

  // Chart 3: Appliance Donut
  const applianceDonutData = appliances.map((a: any) => ({
    name: a.name,
    value: Number(a.estimated_monthly_kwh || 0),
  }));

  // Chart 4: Reconciliation Comparison
  const totalAppKWh = appliances.reduce((sum, a) => sum + Number(a.estimated_monthly_kwh || 0), 0);
  const unallocatedKWh = hasBills ? Math.max(0, latestUnits - totalAppKWh) : 0;
  const actualVsEstimatedData = [
    { name: "Actual Meter (Bill)", value: latestUnits, fill: "#3b82f6" },
    { name: "Modeled Appliances", value: Number(totalAppKWh.toFixed(1)), fill: "#10b981" },
    { name: "Unallocated Standby", value: Number(unallocatedKWh.toFixed(1)), fill: "#f59e0b" },
  ];

  // Chart 5 & 6: Before vs After Optimization (from live API plans only)
  const beforeAfterData = optimizationPlans
    ? [
        {
          plan: "Baseline",
          units: optimizationPlans.balanced?.baseline_units ?? latestUnits,
          savings: 0,
        },
        {
          plan: "Easy Plan",
          units: optimizationPlans.easy?.optimized_units ?? 0,
          savings: optimizationPlans.easy?.monthly_money_saved_rs ?? 0,
        },
        {
          plan: "Balanced Plan",
          units: optimizationPlans.balanced?.optimized_units ?? 0,
          savings: optimizationPlans.balanced?.monthly_money_saved_rs ?? 0,
        },
        {
          plan: "Maximum Plan",
          units: optimizationPlans.maximum?.optimized_units ?? 0,
          savings: optimizationPlans.maximum?.monthly_money_saved_rs ?? 0,
        },
      ]
    : [];

  // Chart 7: K-Means Cluster Centroids from live backend
  const clusterDescriptions = mlData?.kmeans_clustering?.cluster_descriptions || [];
  const clusterData = clusterDescriptions.map((c: any) => ({
    cluster: `${c.cluster} (${c.range})`,
    centroid: c.centroid,
  }));

  const currentPlan = optimizationPlans?.[selectedPlanTier] || null;
  const balancedSavings = optimizationPlans?.balanced?.monthly_money_saved_rs ?? 0;
  const balancedKwhSaved = optimizationPlans?.balanced?.monthly_kwh_saved ?? 0;

  return (
    <div className="space-y-6">
      <Navbar
        title="ML & DSA Electricity Optimization Console"
        subtitle="Real-time APERC FY 2026-27 Tariff Analytics, Scikit-learn Predictions & DSA Schedules"
      />

      {/* APERC Active Banner */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/90 to-slate-900 border border-emerald-800/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-sm text-emerald-300">{provider} (Andhra Pradesh)</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-900 text-emerald-200 border border-emerald-700/60 uppercase">
                APERC FY 2026-27 Telescopic Active
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Slabs: 0-30 @ ₹1.90 | 31-75 @ ₹3.00 | 76-125 @ ₹4.50 | 126-225 @ ₹6.00 | 226-400 @ ₹8.75 | &gt;400 @ ₹9.75
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/upload"
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            Upload Data
          </Link>
          <Link
            href="/reports"
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center gap-1 whitespace-nowrap"
          >
            <span>Download Report</span>
            <FileText className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="p-16 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-600">Loading live analytics, ML models & DSA plans...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-8 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-rose-800 text-xs">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">Could not load dashboard metrics</p>
              <p>{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : !hasBills && appliances.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 text-center space-y-4">
          <Zap className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="text-lg font-bold text-slate-900">No Electricity Bills or Appliances Yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Upload your Andhra Pradesh electricity bill (PDF/Image) or CSV history and register household appliances to unlock APERC tariff audits, ML forecasts, and DSA savings plans.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/upload"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Upload Electricity Bill
            </Link>
            <Link
              href="/appliances"
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              Add Appliances
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Primary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">Latest Billed Energy</span>
                <Zap className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-slate-900">{hasBills ? latestUnits : "—"}</span>
                {hasBills && <span className="text-xs font-bold text-slate-400">kWh</span>}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                {hasBills ? (
                  <>
                    <span className={momUnitsPct > 0 ? "text-rose-600 font-bold" : "text-emerald-600 font-bold"}>
                      {momUnitsPct > 0 ? `+${momUnitsPct}%` : `${momUnitsPct}%`} MoM
                    </span>
                    <span>vs previous cycle</span>
                  </>
                ) : (
                  <span>Upload a bill to compare cycles</span>
                )}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">Latest Payable Bill</span>
                <IndianRupee className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-slate-900">
                  {hasBills ? `₹${latestCost.toLocaleString("en-IN")}` : "—"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Budget: ₹{budget.toLocaleString("en-IN")}</span>
                {hasBills &&
                  (latestCost <= budget ? (
                    <span className="text-emerald-600 font-bold text-[11px]">(Within Budget)</span>
                  ) : (
                    <span className="text-rose-600 font-bold text-[11px]">
                      (Breached by ₹{(latestCost - budget).toFixed(0)})
                    </span>
                  ))}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">Modeled Appliance Load</span>
                <Cpu className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-slate-900">{totalAppKWh.toFixed(1)}</span>
                <span className="text-xs font-bold text-slate-400">kWh/mo</span>
              </div>
              <p className="text-xs text-slate-500">
                {appliances.length} active household devices
                {reconciliation?.unallocated_units_kwh !== undefined && hasBills
                  ? ` • ${reconciliation.unallocated_units_kwh} kWh unallocated`
                  : ""}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">DSA Potential Savings</span>
                <Sparkles className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-emerald-600">₹{balancedSavings}</span>
                <span className="text-xs font-bold text-slate-400">/mo</span>
              </div>
              <p className="text-xs text-slate-500">
                ~{balancedKwhSaved} kWh reduction via Balanced Plan
              </p>
            </div>
          </div>

          {/* SECTION 1: DSA Multi-Tier Optimization Plans */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-base">DSA Energy Optimization Plans</h3>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                    Greedy + Heap DSA
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Deterministic savings via Marginal Conservation Density &amp; APERC FY 2026-27 slabs
                </p>
              </div>

              <div className="flex bg-slate-100 p-1 rounded-xl">
                {(["easy", "balanced", "maximum"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setSelectedPlanTier(tier)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                      selectedPlanTier === tier
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tier} Plan
                  </button>
                ))}
              </div>
            </div>

            {aiPlanSummary && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 leading-relaxed">
                <strong className="text-emerald-800 block mb-0.5">Optimization Insight:</strong>
                {aiPlanSummary}
              </div>
            )}

            {currentPlan && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-0.5">Estimated Monthly Savings</span>
                    <span className="text-lg font-extrabold text-emerald-600">
                      ₹{currentPlan.monthly_money_saved_rs} / month
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-0.5">Energy Reduction</span>
                    <span className="text-lg font-extrabold text-slate-900">
                      {currentPlan.monthly_kwh_saved} kWh ({currentPlan.percentage_saved}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-0.5">Post-Optimization Bill</span>
                    <span className="text-lg font-extrabold text-slate-900">
                      ₹{currentPlan.optimized_bill_amount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-0.5">Carbon Emissions Avoided</span>
                    <span className="text-lg font-extrabold text-emerald-700">
                      {currentPlan.co2_avoided_kg} kg CO₂
                    </span>
                  </div>
                </div>

                {currentPlan.recommendations?.length > 0 ? (
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                      Recommended Operational Adjustments:
                    </h4>
                    <div className="space-y-2">
                      {currentPlan.recommendations.map((rec: any, idx: number) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-slate-100 bg-white hover:border-slate-200 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2 mb-0.5">
                              <span className="font-bold text-slate-900">{rec.appliance_name}</span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 capitalize">
                                {rec.category}
                              </span>
                            </div>
                            <p className="text-slate-500 text-[11px]">{rec.reason}</p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Hours Adjustment</span>
                              <span className="font-semibold text-slate-800">
                                {rec.current_daily_hours}h &rarr; {rec.suggested_daily_hours}h/day
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Monthly Savings</span>
                              <span className="font-bold text-emerald-600 text-sm">
                                ₹{rec.estimated_cost_saved_monthly}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Register non-essential appliances under Appliances to generate specific hour reductions.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* SECTION 2: Interactive Visualizations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Historical Consumption & Forecast */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">1. Historical Consumption &amp; Forecast</h4>
                  <p className="text-[11px] text-slate-500">Monthly units consumed &amp; predicted next cycle</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700">Time-Series</span>
              </div>
              <div className="h-60 w-full">
                {historySeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historySeries}>
                      <defs>
                        <linearGradient id="colorUnits" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} unit=" kWh" />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="units"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#colorUnits)"
                        name="Units (kWh)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Upload bills to visualize historical monthly consumption.
                  </div>
                )}
              </div>
            </div>

            {/* Chart 2: Appliance-wise Consumption Bar Chart */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">2. Appliance-wise Monthly kWh</h4>
                  <p className="text-[11px] text-slate-500">Ranked highest to lowest consumption</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                  DSA Merge Sort
                </span>
              </div>
              <div className="h-60 w-full">
                {applianceBarData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={applianceBarData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis type="number" tick={{ fontSize: 11 }} unit=" kWh" />
                      <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={90} />
                      <Tooltip />
                      <Bar dataKey="kwh" fill="#10b981" radius={[0, 4, 4, 0]} name="Monthly kWh" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No appliances registered yet.
                  </div>
                )}
              </div>
            </div>

            {/* Chart 3: Appliance Share Donut */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">3. Appliance Load Share (%)</h4>
                  <p className="text-[11px] text-slate-500">Relative contribution to modeled household load</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-700">Donut</span>
              </div>
              <div className="h-60 w-full flex items-center justify-center">
                {applianceDonutData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={applianceDonutData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {applianceDonutData.map((_, i) => (
                          <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <span className="text-xs text-slate-400">Add appliances to view share breakdown.</span>
                )}
              </div>
            </div>

            {/* Chart 4: Meter vs Appliance Reconciliation */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">4. Meter vs Appliance Reconciliation</h4>
                  <p className="text-[11px] text-slate-500">Actual bill vs modeled load vs unallocated standby</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-700">Reconciled</span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={actualVsEstimatedData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} unit=" kWh" />
                    <Tooltip />
                    <Bar dataKey="value" name="Energy (kWh)" radius={[6, 6, 0, 0]}>
                      {actualVsEstimatedData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 5: Before and After Optimization Plans */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">5. Before &amp; After Optimization Plans</h4>
                  <p className="text-[11px] text-slate-500">Units comparison across Easy, Balanced &amp; Maximum tiers</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">Multi-Tier</span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={beforeAfterData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="plan" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit=" kWh" />
                    <Tooltip />
                    <Bar dataKey="units" fill="#3b82f6" name="Monthly Units (kWh)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 6: Monthly Rupee Savings */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">6. Monthly Rupee Savings (₹)</h4>
                  <p className="text-[11px] text-slate-500">Tariff-accurate savings under APERC slabs</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">Tariff Slabs</span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={beforeAfterData.filter((d) => d.plan !== "Baseline")}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="plan" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit=" ₹" />
                    <Tooltip />
                    <Bar dataKey="savings" fill="#10b981" name="Monthly Savings (₹)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 7: K-Means Cluster Centroids */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">7. K-Means Consumption Clusters</h4>
                  <p className="text-[11px] text-slate-500">
                    Assigned: {mlData?.kmeans_clustering?.assigned_cluster || "N/A"}
                  </p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">K-Means (k=3)</span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clusterData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="cluster" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="u" />
                    <Tooltip />
                    <Bar dataKey="centroid" fill="#6366f1" name="Cluster Centroid (kWh)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 8: Anomaly Diagnostics */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-900">8. Isolation Forest Diagnostics</h4>
                  <p className="text-[11px] text-slate-500">Statistical outlier &amp; surge detection</p>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">Isolation Forest</span>
              </div>
              <div className="h-60 flex flex-col justify-center items-center text-center p-4">
                {anomalies.length === 0 ? (
                  <div className="space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                    <h5 className="font-bold text-slate-800 text-sm">No Abnormal Spikes Detected</h5>
                    <p className="text-xs text-slate-500 max-w-xs">
                      {mlData?.isolation_forest?.status === "insufficient_data"
                        ? mlData.isolation_forest.message
                        : "Verified billing cycles fall within normal statistical variance bounds."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 text-rose-600">
                    <AlertTriangle className="w-10 h-10 mx-auto" />
                    <h5 className="font-bold text-sm">{anomalies.length} Consumption Surge(s) Flagged</h5>
                    <p className="text-xs text-slate-600">Inspect details under Bill Intelligence.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
