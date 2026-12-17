"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Binary,
  Cpu,
  GitBranch,
  Layers,
  Network,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function PredictionsPage() {
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"ml" | "dsa">("ml");

  useEffect(() => {
    async function loadAnalysis() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.getMLAnalysis();
        setData(res);
      } catch (err: any) {
        const msg = err?.message || "Failed to execute ML & DSA analysis.";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    }
    loadAnalysis();
  }, [toast]);

  const lr = data?.linear_regression || {};
  const rf = data?.random_forest || {};
  const iso = data?.isolation_forest || {};
  const km = data?.kmeans_clustering || {};
  const seasonal = data?.seasonal_analysis || {};
  const appAnalysis = data?.appliance_analysis || {};
  const mergeSortApps = data?.dsa_merge_sort_ranking || [];
  const dpAlloc = data?.dsa_dynamic_programming || {};
  const graphSched = data?.dsa_graph_scheduling || {};

  const rfTrained = Boolean(rf.is_ml_trained);
  const mae = rf.evaluation_metrics?.mae;
  const rmse = rf.evaluation_metrics?.rmse;
  const rfR2 = rf.evaluation_metrics?.r2_score;
  const lowerBound = rf.lower_bound_units ?? 0;
  const upperBound = rf.upper_bound_units ?? 0;
  const predictedUnits = rf.predicted_units ?? 0;
  const lrR2 = lr.r2_score;
  const slope = lr.slope ?? 0;
  const intercept = lr.intercept ?? 0;
  const nextUnits = lr.predicted_next_month_units ?? 0;

  const trendPoints = lr.historical_fitted_points || [];
  const trendData = trendPoints.map((pt: any, idx: number) => ({
    cycle: pt.label || `Month ${idx + 1}`,
    actual: pt.actual,
    predicted: pt.trendline,
  }));

  const featureData = Object.entries(rf.feature_importances || {}).map(([name, weight]) => ({
    feature: name.replace(/_/g, " "),
    importance: Math.round(Number(weight) * 100),
  }));

  return (
    <div className="space-y-6">
      <Navbar
        title="ML Analyzer & Data Structures Predictions"
        subtitle="Honest Scikit-learn Random Forest, OLS Regression, Isolation Forest, K-Means & Seasonal Insights"
      />

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("ml")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "ml"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>ML Analyzer (Scikit-Learn)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("dsa")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "dsa"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>DSA Execution Suite (Merge Sort, DP, DAG)</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 pr-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>{data?.bills_count ?? 0} Verified Bill(s) • Real Training Metrics Only</span>
        </div>
      </div>

      {loading ? (
        <div className="p-16 rounded-3xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-700">Executing Scikit-Learn &amp; DSA Pipeline...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-8 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          <p className="font-bold text-sm mb-1">ML Analysis Failed</p>
          <p>{errorMsg}</p>
        </div>
      ) : activeTab === "ml" ? (
        <div className="space-y-6">
          {/* Insufficient Data Honest Limitation Banner */}
          {!rfTrained && rf.limitation && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Transparent Baseline Mode (Insufficient Historical Bills)</p>
                <p>{rf.limitation}</p>
              </div>
            </div>
          )}

          {/* AI Narrative Card */}
          {data?.ai_explanation && (
            <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> AI ML Analyzer Summary
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-700">
                  {data.ai_powered ? "OpenAI Responses API" : "Deterministic ML Summary"}
                </span>
              </div>
              <p className="leading-relaxed whitespace-pre-wrap">{data.ai_explanation}</p>
            </div>
          )}

          {/* Top 4 ML Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {/* OLS Linear Regression */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">OLS Regression</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                  {lrR2 !== null && lrR2 !== undefined ? `R² = ${lrR2}` : "N/A"}
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900">
                {nextUnits !== null && nextUnits !== undefined ? formatKWh(nextUnits) : "—"}
              </div>
              <p className="text-xs text-slate-500">
                {lr.status === "trained"
                  ? `y = ${slope}x + ${intercept} (${lr.trend_direction})`
                  : lr.message}
              </p>
            </div>

            {/* Random Forest */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Random Forest</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  {rfTrained ? "100 Trees" : "Baseline"}
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900">{formatKWh(predictedUnits)}</div>
              <p className="text-xs text-slate-500">
                {mae !== null && mae !== undefined
                  ? `MAE: ${mae} kWh • RMSE: ${rmse} kWh${rfR2 !== null && rfR2 !== undefined ? ` • R²: ${rfR2}` : ""}`
                  : "Metrics available with ≥ 3 bills"}
              </p>
            </div>

            {/* Isolation Forest */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Isolation Forest</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    iso.anomaly_count > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {iso.status === "insufficient_data"
                    ? "Needs ≥ 3 bills"
                    : iso.anomaly_count > 0
                    ? `${iso.anomaly_count} Outlier(s)`
                    : "Normal"}
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900">
                {iso.status === "insufficient_data"
                  ? "Pending"
                  : iso.anomaly_count > 0
                  ? "Anomaly Flagged"
                  : "Standard Trend"}
              </div>
              <p className="text-xs text-slate-500">
                Analyzed: {iso.total_records_analyzed ?? 0} cycle(s)
              </p>
            </div>

            {/* K-Means */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">K-Means Cluster</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">k = 3</span>
              </div>
              <div className="text-xl font-black text-slate-900">
                {km.assigned_cluster || "Not Classified"}
              </div>
              <p className="text-xs text-slate-500">
                Household load: <strong>{km.household_units ?? 0} kWh</strong>
              </p>
            </div>
          </div>

          {/* OLS Trendline & Random Forest Feature Weights */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Linear Regression: Meter Trendline</h3>
                <p className="text-xs text-slate-500">Actual kWh vs OLS fitted trajectory</p>
              </div>
              <div className="h-64">
                {trendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="cycle" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} unit=" kWh" />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="actual" name="Actual kWh" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="predicted" name="OLS Trendline" stroke="#3b82f6" strokeWidth={2} strokeDasharray="5 5" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Upload at least 2 monthly bills to display linear regression trendline.
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Random Forest: Feature Importance</h3>
                <p className="text-xs text-slate-500">
                  Confidence interval: <strong>{lowerBound} – {upperBound} kWh</strong> ({rf.evaluation_mode?.replace(/_/g, " ")})
                </p>
              </div>
              <div className="h-64">
                {featureData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={featureData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis type="number" stroke="#64748b" fontSize={11} unit="%" />
                      <YAxis type="category" dataKey="feature" stroke="#64748b" fontSize={11} width={130} />
                      <Tooltip />
                      <Bar dataKey="importance" name="Feature Weight (%)" fill="#059669" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Upload ≥ 3 historical bills to train Random Forest feature importances.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Seasonal Analysis & K-Means Profiles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Seasonal Consumption Analysis</h3>
                  <p className="text-xs text-slate-500">{seasonal.message}</p>
                </div>
                <Activity className="w-5 h-5 text-emerald-600" />
              </div>

              {seasonal.seasons?.length > 0 ? (
                <div className="space-y-2.5 text-xs">
                  {seasonal.seasons.map((s: any) => (
                    <div
                      key={s.season}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-slate-900 block">{s.season}</span>
                        <span className="text-[11px] text-slate-500">{s.bills_count} billing cycle(s)</span>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-emerald-700 block">{s.avg_units_kwh} kWh avg</span>
                        <span className="text-[11px] text-slate-500">₹{s.avg_bill_inr} avg bill</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No seasonal bill history available yet.</p>
              )}
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">K-Means Consumption Clusters (k=3)</h3>
                  <p className="text-xs text-slate-500">{km.efficiency_assessment}</p>
                </div>
                <Layers className="w-5 h-5 text-purple-600" />
              </div>

              <div className="space-y-2 text-xs">
                {(km.cluster_descriptions || []).map((c: any, idx: number) => {
                  const isAssigned = km.cluster_index === idx;
                  return (
                    <div
                      key={c.cluster}
                      className={`p-3.5 rounded-xl border flex items-center justify-between ${
                        isAssigned
                          ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold"
                          : "bg-slate-50 border-slate-100 text-slate-600"
                      }`}
                    >
                      <span>
                        Cluster {idx}: {c.cluster} ({c.range}) {isAssigned ? "★ Your Household" : ""}
                      </span>
                      <span>Centroid: {c.centroid} kWh</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Appliance-wise Tariff Cost Attribution */}
          {appAnalysis.appliances?.length > 0 && (
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                Appliance-wise Consumption &amp; APERC Cost Attribution
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Appliance</th>
                      <th className="p-3">Monthly kWh</th>
                      <th className="p-3">Load Share</th>
                      <th className="p-3 text-right">Attributed Energy Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appAnalysis.appliances.map((a: any, idx: number) => (
                      <tr key={a.id || idx}>
                        <td className="p-3 font-semibold text-slate-900">{a.name}</td>
                        <td className="p-3">{a.estimated_monthly_kwh} kWh</td>
                        <td className="p-3">{a.appliance_share_percent}%</td>
                        <td className="p-3 text-right font-bold text-emerald-700">
                          ₹{a.attributed_energy_cost}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-2 text-emerald-600 font-bold text-xs uppercase tracking-wider">
                <ArrowUpDown className="w-4 h-4" />
                <span>O(N log N) Sorting</span>
              </div>
              <h3 className="font-bold text-base text-slate-900">Merge Sort &amp; Heap Sort</h3>
              <div className="space-y-2 pt-2">
                {mergeSortApps.length > 0 ? (
                  mergeSortApps.slice(0, 3).map((a: any, i: number) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-slate-800">
                        {i + 1}. {a.name}
                      </span>
                      <span className="font-mono text-emerald-600 font-bold">
                        {a.estimated_monthly_kwh} kWh
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">No appliances registered.</p>
                )}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-2 text-blue-600 font-bold text-xs uppercase tracking-wider">
                <Binary className="w-4 h-4" />
                <span>Bounded DP Knapsack</span>
              </div>
              <h3 className="font-bold text-base text-slate-900">Daily Energy Allocation</h3>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Daily Budget:</span>
                  <strong className="text-slate-800">{dpAlloc.max_daily_budget_kwh ?? 0} kWh</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Allocated Energy:</span>
                  <strong className="text-emerald-600 font-bold">
                    {dpAlloc.total_allocated_daily_kwh ?? 0} kWh
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Utility Score:</span>
                  <strong className="text-blue-600 font-bold">
                    {dpAlloc.total_utility_score ?? 0}
                  </strong>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-2 text-purple-600 font-bold text-xs uppercase tracking-wider">
                <Network className="w-4 h-4" />
                <span>DAG Topological Sort</span>
              </div>
              <h3 className="font-bold text-base text-slate-900">Peak Load Scheduler</h3>
              <div className="flex flex-wrap gap-1.5">
                {(graphSched.topological_sequence?.scheduling_order || []).length > 0 ? (
                  graphSched.topological_sequence.scheduling_order.map((item: string, idx: number) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded font-medium text-[10px]"
                    >
                      {idx + 1}. {item}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">No appliances scheduled.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
