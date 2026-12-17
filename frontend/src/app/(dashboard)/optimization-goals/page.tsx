"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { useToast } from "@/components/toast-provider";
import {
  ArrowRight,
  Flame,
  IndianRupee,
  Leaf,
  Scale,
  ShieldCheck,
  Sliders,
  Target,
  TrendingDown,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";

const GOAL_OPTIONS = [
  { id: "reduce_bill", title: "A. Reduce Monthly Electricity Bill", description: "Target highest APERC tariff slabs to maximize rupee savings.", icon: IndianRupee },
  { id: "reduce_kwh", title: "B. Reduce Total Consumption (kWh)", description: "Conserve total kilowatt-hours to lower household demand.", icon: Zap },
  { id: "identify_high_consumers", title: "C. Identify High-Draw Appliances", description: "Rank heavy loads via DSA sorting and energy density.", icon: Flame },
  { id: "reduce_unnecessary_hours", title: "D. Reduce Idle Operating Hours", description: "Eliminate redundant runtime on fans, heaters, and lights.", icon: Sliders },
  { id: "reduce_carbon_emissions", title: "E. Reduce Carbon Emissions", description: "Lower CO₂ emissions using CEA India baseline (0.820 kg/kWh).", icon: Leaf },
  { id: "maintain_comfort", title: "F. Optimize While Maintaining Comfort", description: "Apply practical tweaks (e.g., AC 24°C) without comfort loss.", icon: ShieldCheck },
  { id: "set_budget", title: "G. Enforce Monthly Budget Cap", description: "Receive early alerts when ML forecast exceeds budget.", icon: Target },
];

export default function OptimizationGoalsPage() {
  const router = useRouter();
  const toast = useToast();
  const [selectedGoals, setSelectedGoals] = useState<string[]>(["reduce_bill", "reduce_kwh", "maintain_comfort"]);
  const [targetReduction, setTargetReduction] = useState<number>(15);
  const [budget, setBudget] = useState<number>(2500);
  const [protectedApps, setProtectedApps] = useState<string[]>(["refrigerator", "medical_equipment"]);
  const [preference, setPreference] = useState<string>("minimum_cost");
  const [comfortLevel, setComfortLevel] = useState<string>("balanced");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .getOptimizationGoals()
      .then((res) => {
        if (res) {
          if (res.goals) setSelectedGoals(res.goals);
          if (res.target_reduction_percent) setTargetReduction(Number(res.target_reduction_percent));
          if (res.desired_monthly_budget) setBudget(Number(res.desired_monthly_budget));
          if (res.protected_appliances) setProtectedApps(res.protected_appliances);
          if (res.preference_priority) setPreference(res.preference_priority);
          if (res.comfort_priority_level) setComfortLevel(res.comfort_priority_level);
        }
      })
      .catch(() => {});
  }, []);

  const toggleGoal = (id: string) => {
    if (selectedGoals.includes(id)) {
      if (selectedGoals.length > 1) setSelectedGoals(selectedGoals.filter((g) => g !== id));
    } else {
      setSelectedGoals([...selectedGoals, id]);
    }
  };

  const toggleProtected = (name: string) => {
    if (protectedApps.includes(name)) {
      setProtectedApps(protectedApps.filter((p) => p !== name));
    } else {
      setProtectedApps([...protectedApps, name]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.saveOptimizationGoals({
        goals: selectedGoals,
        target_reduction_percent: targetReduction,
        desired_monthly_budget: budget,
        protected_appliances: protectedApps,
        preference_priority: preference,
        comfort_priority_level: comfortLevel,
      });
      await api.generateOptimizationPlans();
      toast.success("Optimization goals saved & DSA plans updated!");
      router.push("/dashboard");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save optimization goals.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Navbar
        title="Optimization Goals & DSA Constraints"
        subtitle="Define target savings, protected essential appliances, and comfort levels"
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div>
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
              Step 3 of 4 in Optimization Workflow
            </span>
            <h3 className="text-base font-bold text-slate-800">Select Optimization Objectives</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {GOAL_OPTIONS.map((g) => {
              const Icon = g.icon;
              const isSelected = selectedGoals.includes(g.id);
              return (
                <div
                  key={g.id}
                  onClick={() => toggleGoal(g.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3 select-none ${
                    isSelected
                      ? "bg-emerald-50/70 border-emerald-500 shadow-xs"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-xs text-slate-900 block leading-tight mb-1">{g.title}</span>
                    <p className="text-[11px] text-slate-500 leading-normal">{g.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h4 className="font-bold text-xs text-slate-800 flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-emerald-600" />
              <span>Target Reduction</span>
            </h4>
            <div className="flex gap-2">
              {[10, 15, 20, 25].map((pct) => (
                <button
                  type="button"
                  key={pct}
                  onClick={() => setTargetReduction(pct)}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition-colors ${
                    targetReduction === pct
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h4 className="font-bold text-xs text-slate-800 flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-emerald-600" />
              <span>Monthly Budget (₹)</span>
            </h4>
            <input
              type="number"
              step="100"
              min="500"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h4 className="font-bold text-xs text-slate-800 flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-600" />
              <span>Optimization Priority</span>
            </h4>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreference("minimum_cost")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold ${
                  preference === "minimum_cost" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                Min. Cost
              </button>
              <button
                type="button"
                onClick={() => setPreference("minimum_consumption")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold ${
                  preference === "minimum_consumption" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                Min. kWh
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h4 className="font-bold text-xs text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Comfort Mode</span>
            </h4>
            <select
              value={comfortLevel}
              onChange={(e) => setComfortLevel(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
            >
              <option value="maximum_comfort">Maximum Comfort</option>
              <option value="balanced">Balanced (Recommended)</option>
              <option value="maximum_savings">Maximum Savings</option>
            </select>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-emerald-700">
            <ShieldCheck className="w-5 h-5" />
            <h4 className="font-bold text-xs">Essential Appliances Safety Guarantee</h4>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-xs">
            {[
              { id: "refrigerator", label: "Refrigerator" },
              { id: "medical_equipment", label: "Medical Equipment" },
              { id: "cctv_security", label: "Security & CCTV" },
              { id: "water_pump", label: "Water Pump" },
            ].map((item) => {
              const isChecked = protectedApps.includes(item.id);
              return (
                <label
                  key={item.id}
                  className={`p-3 rounded-xl border flex items-center gap-2.5 cursor-pointer text-xs font-semibold ${
                    isChecked ? "bg-emerald-50 border-emerald-400 text-emerald-900" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleProtected(item.id)}
                    className="accent-emerald-600"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md disabled:opacity-50"
          >
            <span>{loading ? "Saving & Running DSA Optimizer..." : "Save Goals & Generate Plans"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
