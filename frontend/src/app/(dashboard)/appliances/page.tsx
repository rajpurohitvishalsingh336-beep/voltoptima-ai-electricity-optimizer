"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { useToast } from "@/components/toast-provider";
import {
  ArrowRight,
  Cpu,
  Edit2,
  Flame,
  Laptop,
  Lightbulb,
  Microwave,
  Monitor,
  Refrigerator as FridgeIcon,
  Shirt,
  Trash2,
  Tv,
  Utensils,
  Waves,
  Wind,
  Zap,
} from "lucide-react";
import Link from "next/link";

const ALL_16_APPLIANCES = [
  { key: "air_conditioner", label: "Air Conditioner", icon: Wind, defaultWatts: 1450, defaultHours: 6.0, defaultDuty: 0.6, isInverter: true, category: "air_conditioner" },
  { key: "refrigerator", label: "Refrigerator", icon: FridgeIcon, defaultWatts: 210, defaultHours: 24.0, defaultDuty: 0.4, isInverter: true, category: "refrigerator" },
  { key: "ceiling_fan", label: "Ceiling Fan", icon: Wind, defaultWatts: 28, defaultHours: 14.0, defaultDuty: 1.0, isInverter: false, category: "ceiling_fan" },
  { key: "washing_machine", label: "Washing Machine", icon: Waves, defaultWatts: 500, defaultHours: 1.0, defaultDuty: 0.6, isInverter: true, category: "washing_machine" },
  { key: "television", label: "Television", icon: Tv, defaultWatts: 90, defaultHours: 4.5, defaultDuty: 1.0, isInverter: false, category: "television" },
  { key: "water_heater", label: "Water Heater / Geyser", icon: Flame, defaultWatts: 2000, defaultHours: 1.0, defaultDuty: 1.0, isInverter: false, category: "water_heater" },
  { key: "water_pump", label: "Water Pump (1 HP)", icon: Zap, defaultWatts: 750, defaultHours: 0.75, defaultDuty: 1.0, isInverter: false, category: "water_pump" },
  { key: "lighting", label: "LED Lights", icon: Lightbulb, defaultWatts: 12, defaultHours: 8.0, defaultDuty: 1.0, isInverter: false, category: "lighting" },
  { key: "laptop", label: "Laptop", icon: Laptop, defaultWatts: 65, defaultHours: 6.0, defaultDuty: 0.85, isInverter: false, category: "laptop" },
  { key: "computer", label: "Desktop Computer", icon: Monitor, defaultWatts: 180, defaultHours: 5.0, defaultDuty: 0.9, isInverter: false, category: "computer" },
  { key: "microwave", label: "Microwave Oven", icon: Microwave, defaultWatts: 1200, defaultHours: 0.35, defaultDuty: 1.0, isInverter: false, category: "microwave" },
  { key: "electric_iron", label: "Electric Iron", icon: Shirt, defaultWatts: 1000, defaultHours: 0.5, defaultDuty: 0.6, isInverter: false, category: "electric_iron" },
  { key: "rice_cooker", label: "Electric Rice Cooker", icon: Utensils, defaultWatts: 700, defaultHours: 0.75, defaultDuty: 0.8, isInverter: false, category: "kitchen" },
  { key: "mixer_grinder", label: "Mixer Grinder", icon: Zap, defaultWatts: 500, defaultHours: 0.3, defaultDuty: 0.7, isInverter: false, category: "kitchen" },
  { key: "dishwasher", label: "Dishwasher", icon: Waves, defaultWatts: 1200, defaultHours: 1.0, defaultDuty: 0.65, isInverter: true, category: "kitchen" },
  { key: "other", label: "Other / Custom Appliance", icon: Cpu, defaultWatts: 150, defaultHours: 2.0, defaultDuty: 1.0, isInverter: false, category: "other" },
];

export default function AppliancesPage() {
  const toast = useToast();
  const [appliances, setAppliances] = useState<any[]>([]);
  const [reconciliation, setReconciliation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    category: "air_conditioner",
    brand_model: "",
    quantity: 1,
    rated_wattage: 1450,
    daily_usage_hours: 6.0,
    days_used_per_month: 30,
    duty_cycle: 0.6,
    is_inverter: false,
    efficiency_rating: "5_star",
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [apps, recon] = await Promise.all([api.getAppliances(), api.getReconciliation()]);
      setAppliances(apps || []);
      setReconciliation(recon);
    } catch (e: any) {
      const msg = e?.message || "Failed to load appliances.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCard = (preset: any) => {
    setEditingId(null);
    setForm({
      name: preset.label,
      category: preset.category,
      brand_model: "Standard Model",
      quantity: 1,
      rated_wattage: preset.defaultWatts,
      daily_usage_hours: preset.defaultHours,
      days_used_per_month: 30,
      duty_cycle: preset.defaultDuty,
      is_inverter: preset.isInverter,
      efficiency_rating: "5_star",
    });
    setShowConfigModal(true);
  };

  const handleEditAppliance = (app: any) => {
    setEditingId(app.id);
    setForm({
      name: app.name,
      category: app.category,
      brand_model: app.brand_model || "",
      quantity: Number(app.quantity || 1),
      rated_wattage: Number(app.rated_wattage || 100),
      daily_usage_hours: Number(app.daily_usage_hours || 1),
      days_used_per_month: Number(app.days_used_per_month || 30),
      duty_cycle: Number(app.duty_cycle || 1),
      is_inverter: Boolean(app.is_inverter),
      efficiency_rating: app.efficiency_rating || "3_star",
    });
    setShowConfigModal(true);
  };

  const handleSaveAppliance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.updateAppliance(editingId, form);
        toast.success("Appliance updated.");
      } else {
        await api.addAppliance(form);
        toast.success("Appliance added to household inventory.");
      }
      setShowConfigModal(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save appliance.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteAppliance(id);
      toast.success("Appliance removed.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete appliance.");
    }
  };

  const effectiveDuty = form.is_inverter && form.duty_cycle > 0.5 ? Number((form.duty_cycle * 0.85).toFixed(2)) : form.duty_cycle;
  const liveDailyKWh = (form.rated_wattage * form.daily_usage_hours * form.quantity * effectiveDuty) / 1000.0;
  const liveMonthlyKWh = liveDailyKWh * form.days_used_per_month;
  const liveMonthlyCost = liveMonthlyKWh * 6.0;
  const totalAppLoadKWh = appliances.reduce((sum, a) => sum + Number(a.estimated_monthly_kwh || 0), 0);

  return (
    <div className="space-y-6">
      <Navbar
        title="Select & Manage Household Appliances"
        subtitle="Configure Rated Wattage, Duty Cycles, Operating Hours & Meter Reconciliation"
      />

      {/* Workflow Banner */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider font-semibold text-emerald-400">
            Step 2 of 4 in Optimization Workflow
          </span>
          <h3 className="text-sm font-bold text-slate-100">
            Click any card below to register appliances for reconciliation &amp; optimization
          </h3>
        </div>
        <Link
          href="/optimization-goals"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all whitespace-nowrap"
        >
          <span>Next: Optimization Goals</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* 16 Selectable Appliance Cards Grid */}
      <div>
        <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <span>Household Appliance Roster (16 Categories)</span>
          <span className="text-xs font-normal text-slate-500">— Click to configure &amp; add</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {ALL_16_APPLIANCES.map((item) => {
            const Icon = item.icon;
            const alreadyAdded = appliances.some(
              (a) => a.category === item.category || a.name?.toLowerCase().includes(item.label.toLowerCase())
            );
            return (
              <button
                type="button"
                key={item.key}
                onClick={() => handleSelectCard(item)}
                className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-2 relative ${
                  alreadyAdded
                    ? "bg-emerald-50/70 border-emerald-300 text-emerald-900 shadow-xs"
                    : "bg-white border-slate-200 text-slate-700 hover:border-emerald-500 hover:shadow-xs"
                }`}
              >
                {alreadyAdded && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500" />}
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    alreadyAdded ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-bold leading-tight line-clamp-2">{item.label}</span>
                <span className="text-[9px] text-slate-400 font-medium">~{item.defaultWatts}W</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reconciliation Summary */}
      {reconciliation && reconciliation.has_verified_bill && (
        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="font-bold text-emerald-900 block">Appliance-to-Meter Reconciliation</span>
            <p className="text-emerald-800">{reconciliation.explanation}</p>
          </div>
          <div className="flex gap-4 shrink-0">
            <div>
              <span className="text-emerald-700 block">Meter</span>
              <strong>{reconciliation.actual_meter_units} kWh</strong>
            </div>
            <div>
              <span className="text-emerald-700 block">Appliances</span>
              <strong>{reconciliation.total_estimated_appliance_kwh} kWh</strong>
            </div>
            <div>
              <span className="text-amber-700 block">Unallocated</span>
              <strong>{reconciliation.unallocated_units_kwh} kWh</strong>
            </div>
          </div>
        </div>
      )}

      {/* Config Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  {editingId ? `Edit ${form.name}` : form.name}
                </h4>
                <p className="text-xs text-slate-500">Physics-based energy consumption configuration</p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAppliance} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Appliance Name</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Brand &amp; Model</label>
                  <input
                    type="text"
                    value={form.brand_model}
                    onChange={(e) => setForm({ ...form, brand_model: e.target.value })}
                    placeholder="e.g. LG DUALCOOL"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Wattage (W)</label>
                  <input
                    type="number"
                    required
                    min={5}
                    value={form.rated_wattage}
                    onChange={(e) => setForm({ ...form, rated_wattage: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Quantity</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Hours / Day</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    max={24}
                    required
                    value={form.daily_usage_hours}
                    onChange={(e) => setForm({ ...form, daily_usage_hours: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Duty Cycle (0.1 - 1.0)</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.1}
                    max={1.0}
                    value={form.duty_cycle}
                    onChange={(e) => setForm({ ...form, duty_cycle: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    id="is_inv"
                    checked={form.is_inverter}
                    onChange={(e) => setForm({ ...form, is_inverter: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <label htmlFor="is_inv" className="font-semibold text-slate-700 cursor-pointer">
                    Inverter (15% lower cycling draw)
                  </label>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-emerald-900">
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block">Live Estimate:</span>
                  <span className="text-xs font-semibold">
                    ({form.rated_wattage}W × {form.daily_usage_hours}h × {form.quantity} × {form.days_used_per_month}d ×{" "}
                    {effectiveDuty}) / 1000
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-base font-bold text-emerald-700 block">
                    {liveMonthlyKWh.toFixed(1)} kWh/mo
                  </span>
                  <span className="text-[10px] text-emerald-600 font-medium">~₹{liveMonthlyCost.toFixed(0)}/mo</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-sm"
                >
                  {editingId ? "Update Appliance" : "Save Appliance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-800 text-base">Your Active Household Inventory</h3>
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                {appliances.length} Registered
              </span>
            </div>
            <p className="text-xs text-slate-500">Ranked by estimated monthly consumption</p>
          </div>
          <div className="text-right">
            <span className="text-xs text-slate-400 block">Total Modeled Load</span>
            <span className="text-lg font-bold text-emerald-600">{totalAppLoadKWh.toFixed(1)} kWh/month</span>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading appliances...</div>
        ) : errorMsg ? (
          <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">{errorMsg}</div>
        ) : appliances.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No appliances added yet. Click any appliance category card above to add devices.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3">Rank</th>
                  <th className="p-3">Appliance</th>
                  <th className="p-3">Wattage</th>
                  <th className="p-3">Daily Runtime</th>
                  <th className="p-3">Qty</th>
                  <th className="p-3">Duty Cycle</th>
                  <th className="p-3">Monthly Energy</th>
                  <th className="p-3">Share (%)</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {appliances.map((a, idx) => {
                  const share =
                    totalAppLoadKWh > 0 ? ((Number(a.estimated_monthly_kwh) / totalAppLoadKWh) * 100).toFixed(1) : "0";
                  return (
                    <tr key={a.id || idx} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-400">#{idx + 1}</td>
                      <td className="p-3">
                        <span className="font-semibold text-slate-800 block">{a.name}</span>
                        <span className="text-[10px] text-slate-400 capitalize">
                          {a.category} {a.is_inverter ? "• Inverter" : ""}
                        </span>
                      </td>
                      <td className="p-3">{a.rated_wattage}W</td>
                      <td className="p-3">{a.daily_usage_hours}h / day</td>
                      <td className="p-3">{a.quantity}</td>
                      <td className="p-3">{a.duty_cycle ? `${(a.duty_cycle * 100).toFixed(0)}%` : "100%"}</td>
                      <td className="p-3 font-bold text-emerald-600">
                        {Number(a.estimated_monthly_kwh).toFixed(1)} kWh
                      </td>
                      <td className="p-3 font-semibold text-slate-600">{share}%</td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditAppliance(a)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors"
                            title="Edit Appliance"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(a.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-md hover:bg-rose-50 transition-colors"
                            title="Delete Appliance"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
