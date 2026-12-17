"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatCurrency, formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { ShieldCheck, Sparkles } from "lucide-react";

export default function RecommendationsPage() {
  const toast = useToast();
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [aiInsights, setAiInsights] = useState<{ summary: string; ai_powered: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadRecs() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [data, aiData] = await Promise.all([
          api.getRecommendations(),
          api.getAIRecommendations().catch(() => null),
        ]);
        setRecommendations(data || []);
        if (aiData?.summary) {
          setAiInsights({ summary: aiData.summary, ai_powered: Boolean(aiData.ai_powered) });
        }
      } catch (err: any) {
        const msg = err?.message || "Failed to load recommendations.";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    }
    loadRecs();
  }, [toast]);

  return (
    <div className="space-y-6">
      <Navbar
        title="Personalized Energy Recommendations"
        subtitle="Deterministic APERC savings calculations paired with AI explanation & prioritization"
      />

      <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-950 to-slate-900 border border-emerald-800/40 text-white space-y-2">
        <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" />
          <span>Deterministic APERC Tariff Verification</span>
        </div>
        <h2 className="text-xl font-bold text-white">Verified Data-Driven Saving Strategies</h2>
        <p className="text-xs text-slate-300 max-w-2xl">
          Every energy and rupee savings figure is computed deterministically from your registered appliances and official APERC FY 2026-27 telescopic tariff slabs.
        </p>
      </div>

      {aiInsights && (
        <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-emerald-800 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> AI Prioritized Optimization Strategy
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-700">
              {aiInsights.ai_powered ? "OpenAI Responses API" : "Deterministic Priority Summary"}
            </span>
          </div>
          <p className="leading-relaxed whitespace-pre-wrap">{aiInsights.summary}</p>
        </div>
      )}

      {loading ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Generating tailored recommendations...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {errorMsg}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {recommendations.map((rec, i) => (
            <div
              key={i}
              className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-emerald-300 transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-base text-slate-900">{rec.title}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                      rec.priority === "high"
                        ? "bg-rose-100 text-rose-700"
                        : rec.priority === "medium"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {rec.priority} Priority
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 space-y-1">
                  <p>
                    <strong>Finding:</strong> {rec.finding}
                  </p>
                  <p className="text-slate-500">
                    <strong>Evidence:</strong> {rec.evidence}
                  </p>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed font-medium">{rec.recommended_action}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[11px] text-slate-400 block font-medium">Potential Monthly Savings</span>
                  <span className="text-base font-black text-emerald-600">
                    {formatCurrency(rec.estimated_cost_saved_monthly)} / mo
                  </span>
                  <span className="text-[11px] text-slate-500 font-semibold block">
                    ({formatKWh(rec.estimated_units_saved_monthly)})
                  </span>
                </div>

                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200 uppercase">
                  Difficulty: {rec.difficulty}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
