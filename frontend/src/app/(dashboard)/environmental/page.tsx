"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { Car, Flame, Leaf, Trees } from "lucide-react";

export default function EnvironmentalPage() {
  const toast = useToast();
  const [impact, setImpact] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadImpact() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await api.getEnvironmentalImpact();
        setImpact(data);
      } catch (err: any) {
        const msg = err?.message || "Failed to load environmental metrics.";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    }
    loadImpact();
  }, [toast]);

  return (
    <div className="space-y-6">
      <Navbar
        title="Environmental Impact & Decarbonization"
        subtitle="Verified greenhouse gas avoidance using Central Electricity Authority (CEA) India v19"
      />

      {loading ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Calculating carbon avoidance metrics...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {errorMsg}
        </div>
      ) : (
        <>
          <div className="p-8 rounded-3xl bg-gradient-to-br from-emerald-900 via-teal-950 to-slate-900 text-white shadow-xl border border-emerald-800/40">
            <div className="max-w-2xl space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
                <Leaf className="w-4 h-4" />
                <span>Verified Carbon Offset ({impact?.bills_analyzed ?? 0} Billing Cycles Analyzed)</span>
              </div>

              <h2 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
                {impact?.co2_avoided_kg ?? 0}{" "}
                <span className="text-2xl font-bold text-emerald-300">kg CO₂e</span>
              </h2>

              <p className="text-slate-300 text-sm leading-relaxed">
                Cumulative reduction of{" "}
                <strong className="text-white">{formatKWh(impact?.cumulative_units_saved_kwh ?? 0)}</strong> across your
                verified billing history.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Trees className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Trees Equivalent
                </span>
                <div className="text-2xl font-black text-slate-900">{impact?.trees_equivalent ?? 0} Trees</div>
              </div>
              <p className="text-xs text-slate-500">Annual absorption baseline: 21.77 kg CO₂/year/tree.</p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Thermal Coal Avoided
                </span>
                <div className="text-2xl font-black text-slate-900">{impact?.coal_avoided_kg ?? 0} kg</div>
              </div>
              <p className="text-xs text-slate-500">~0.55 kg thermal coal per generated kWh.</p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Car className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  Passenger Vehicle Km
                </span>
                <div className="text-2xl font-black text-slate-900">{impact?.car_km_avoided ?? 0} km</div>
              </div>
              <p className="text-xs text-slate-500">Tailpipe emission offset (~0.17 kg CO₂/km).</p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <h3 className="font-bold text-base text-slate-900">Standardized Scientific Methodology</h3>
            <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-700 leading-relaxed space-y-1.5">
              <p>
                <strong>Emission Factor:</strong> <code>{impact?.grid_emission_factor} kg CO₂ / kWh</code>
              </p>
              <p>
                <strong>Source:</strong> {impact?.emission_factor_source}
              </p>
              <p>
                <strong>Formula:</strong> {impact?.methodology}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
