"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { useToast } from "@/components/toast-provider";
import { CheckCircle2 } from "lucide-react";

export default function SettingsPage() {
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [householdName, setHouseholdName] = useState("Primary AP Household");
  const [provider, setProvider] = useState("APSPDCL");
  const [state, setState] = useState("Andhra Pradesh");
  const [city, setCity] = useState("Vijayawada");
  const [sanctionedLoad, setSanctionedLoad] = useState(2.0);
  const [budget, setBudget] = useState(2500);
  const [members, setMembers] = useState(4);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      try {
        const h = await api.getHousehold();
        if (h) {
          if (h.user_id) setUserId(h.user_id);
          if (h.email) setEmail(h.email);
          if (h.household_name) setHouseholdName(h.household_name);
          if (h.electricity_provider) setProvider(h.electricity_provider);
          if (h.state) setState(h.state);
          if (h.city) setCity(h.city);
          if (h.sanctioned_load_kw) setSanctionedLoad(Number(h.sanctioned_load_kw));
          if (h.monthly_budget !== undefined) setBudget(Number(h.monthly_budget));
          if (h.num_members) setMembers(Number(h.num_members));
        }
      } catch (err: any) {
        toast.error(err?.message || "Failed to load household profile.");
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, [toast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await api.updateHousehold({
        household_name: householdName,
        electricity_provider: provider,
        state,
        city,
        sanctioned_load_kw: sanctionedLoad,
        monthly_budget: budget,
        num_members: members,
      });
      if (typeof window !== "undefined") {
        localStorage.setItem("volt_user_provider", provider);
        localStorage.setItem("volt_user_state", state);
      }
      setSaved(true);
      toast.success("Household tariff & budget settings saved.");
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Navbar
        title="Settings & Household Preferences"
        subtitle="Configure your Andhra Pradesh DISCOM, sanctioned load, and monthly electricity budget"
      />

      <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="font-bold text-base text-slate-900">Household &amp; Tariff Configuration</h3>
          <p className="text-xs text-slate-500">
            Synced directly with Supabase &amp; backend APERC tariff/ML engines
          </p>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading household settings...</div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">User ID</label>
                <input
                  type="text"
                  disabled
                  value={userId || "N/A"}
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg font-mono text-slate-700 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Account Email</label>
                <input
                  type="text"
                  disabled
                  value={email || "Not set (User ID account)"}
                  className="w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Household Name</label>
                <input
                  type="text"
                  required
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">State</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                >
                  <option value="Andhra Pradesh">Andhra Pradesh</option>
                  <option value="Telangana">Telangana</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Tamil Nadu">Tamil Nadu</option>
                  <option value="Maharashtra">Maharashtra</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">DISCOM Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                >
                  <option value="APSPDCL">APSPDCL (Southern Power AP)</option>
                  <option value="APCPDCL">APCPDCL (Central Power AP)</option>
                  <option value="APEPDCL">APEPDCL (Eastern Power AP)</option>
                  <option value="MSEDCL">MSEDCL (Maharashtra)</option>
                  <option value="BESCOM">BESCOM (Karnataka)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Sanctioned Load (kW)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="50"
                  value={sanctionedLoad}
                  onChange={(e) => setSanctionedLoad(parseFloat(e.target.value) || 2.0)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Monthly Budget (₹)</label>
                <input
                  type="number"
                  step="100"
                  min="0"
                  value={budget}
                  onChange={(e) => setBudget(parseFloat(e.target.value) || 2500)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
            </div>

            <div className="max-w-xs">
              <label className="font-semibold text-slate-700 block mb-1">Household Members</label>
              <input
                type="number"
                min={1}
                max={30}
                value={members}
                onChange={(e) => setMembers(parseInt(e.target.value, 10) || 4)}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>

            <div className="pt-2 flex items-center justify-between">
              {saved ? (
                <span className="text-emerald-600 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Preferences saved to backend
                </span>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md shadow-emerald-600/20 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Configuration"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
