"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatCurrency, formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { RotateCcw, TrendingDown } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Link from "next/link";

interface SimulatorItem {
  id: string;
  name: string;
  category: string;
  rated_wattage: number;
  original_daily_hours: number;
  new_daily_hours: number;
  quantity: number;
  duty_cycle: number;
}

export default function SimulatorPage() {
  const toast = useToast();
  const [items, setItems] = useState<SimulatorItem[]>([]);
  const [simulation, setSimulation] = useState<any>(null);
  const [provider, setProvider] = useState("APSPDCL");
  const [sanctionedLoad, setSanctionedLoad] = useState(2.0);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    async function loadAppliancesForSimulation() {
      setLoading(true);
      try {
        const [apps, household] = await Promise.all([
          api.getAppliances(),
          api.getHousehold().catch(() => null),
        ]);
        const prov = household?.electricity_provider || "APSPDCL";
        const load = Number(household?.sanctioned_load_kw || 2.0);
        setProvider(prov);
        setSanctionedLoad(load);

        if (apps && apps.length > 0) {
          const simItems: SimulatorItem[] = apps.map((a: any) => ({
            id: a.id,
            name: a.name,
            category: a.category,
            rated_wattage: Number(a.rated_wattage),
            original_daily_hours: Number(a.daily_usage_hours),
            new_daily_hours: Math.max(0, Number((Number(a.daily_usage_hours) * 0.85).toFixed(1))),
            quantity: Number(a.quantity || 1),
            duty_cycle: Number(a.duty_cycle || 1.0),
          }));
          setItems(simItems);
          await runSimulationWithItems(simItems, prov, load);
        }
      } catch (err: any) {
        toast.error(err?.message || "Failed to load appliances for simulator.");
      } finally {
        setLoading(false);
      }
    }
    loadAppliancesForSimulation();
  }, [toast]);

  const runSimulationWithItems = async (
    itemsList: SimulatorItem[],
    prov: string = provider,
    loadKw: number = sanctionedLoad
  ) => {
    if (itemsList.length === 0) return;
    setSimulating(true);
    try {
      const res = await api.simulateSavings({
        adjustments: itemsList,
        provider_name: prov,
        sanctioned_load_kw: loadKw,
      });
      setSimulation(res);
    } catch (err: any) {
      toast.error(err?.message || "Simulation failed.");
    } finally {
      setSimulating(false);
    }
  };

  const handleHourChange = (index: number, newHours: number) => {
    const updated = [...items];
    updated[index].new_daily_hours = Number(newHours);
    setItems(updated);
    runSimulationWithItems(updated);
  };

  const handleReset = () => {
    const reset = items.map((i) => ({ ...i, new_daily_hours: i.original_daily_hours }));
    setItems(reset);
    runSimulationWithItems(reset);
  };

  const chartData = [
    {
      metric: "Monthly Units (kWh)",
      Original: simulation?.original_monthly_kwh || 0,
      Optimized: simulation?.new_monthly_kwh || 0,
    },
    {
      metric: "Monthly Cost (₹)",
      Original: simulation?.original_estimated_bill || 0,
      Optimized: simulation?.new_estimated_bill || 0,
    },
  ];

  return (
    <div className="space-y-6">
      <Navbar
        title="Interactive Energy Savings Simulator"
        subtitle={`Real-time ${provider} APERC tariff impact & CO₂ savings for your registered appliances`}
      />

      {loading ? (
        <div className="p-16 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-600">Loading your registered appliances...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
          <p className="text-base font-bold text-slate-900">No Appliances Registered</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Add your household appliances first to simulate interactive daily hour reductions and APERC slab savings.
          </p>
          <Link
            href="/appliances"
            className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
          >
            Select Appliances
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-5">
            <div className="p-5 rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                Monthly Money Saved {simulating ? "• Updating..." : ""}
              </span>
              <div className="text-3xl font-black">{formatCurrency(simulation?.money_saved_monthly || 0)}</div>
              <span className="text-xs text-emerald-100 flex items-center gap-1 font-semibold">
                <TrendingDown className="w-3.5 h-3.5" /> {simulation?.percentage_reduction || 0}% Unit Reduction
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Units Saved</span>
              <div className="text-2xl font-black text-slate-900">{formatKWh(simulation?.units_saved_monthly || 0)}</div>
              <p className="text-xs text-slate-500">
                From {simulation?.original_monthly_kwh || 0} &rarr; {simulation?.new_monthly_kwh || 0} kWh
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">CO₂ Avoided</span>
              <div className="text-2xl font-black text-teal-600">{simulation?.co2_avoided_kg || 0} kg</div>
              <p className="text-xs text-slate-500">CEA Baseline (0.82 kg/kWh)</p>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Trees Equivalent</span>
              <div className="text-2xl font-black text-emerald-600">{simulation?.trees_equivalent || 0} Trees</div>
              <p className="text-xs text-slate-500">Annual absorption baseline</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-base text-slate-900">Adjust Daily Appliance Hours</h3>
                  <p className="text-xs text-slate-500">Move sliders to compute real {provider} APERC tariff impact</p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-4">
                {items.map((item, idx) => (
                  <div key={item.id || idx} className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{item.name}</span>
                        <span className="text-slate-400 block text-[11px]">
                          {item.rated_wattage}W × {item.quantity} • Original: {item.original_daily_hours} hrs/day
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-emerald-600 text-sm">{item.new_daily_hours} hrs</span>
                        <span className="text-[11px] text-slate-400 block">
                          {item.new_daily_hours < item.original_daily_hours
                            ? `(-${(item.original_daily_hours - item.new_daily_hours).toFixed(1)} hrs)`
                            : "(Baseline)"}
                        </span>
                      </div>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="24"
                      step="0.5"
                      value={item.new_daily_hours}
                      onChange={(e) => handleHourChange(idx, parseFloat(e.target.value))}
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4 flex flex-col">
              <div>
                <h3 className="font-bold text-base text-slate-900">Before vs. After Comparison</h3>
                <p className="text-xs text-slate-500">Calculated using official {provider} APERC telescopic slabs</p>
              </div>

              <div className="flex-1 min-h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 20, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="Original" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Optimized" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
