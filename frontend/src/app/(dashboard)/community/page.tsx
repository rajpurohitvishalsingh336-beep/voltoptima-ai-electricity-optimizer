"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatCurrency, formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { Calendar, CheckCircle2, ShieldCheck } from "lucide-react";

export default function CommunityPage() {
  const toast = useToast();
  const [stats, setStats] = useState<any>(null);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  useEffect(() => {
    async function loadCommunity() {
      setLoading(true);
      try {
        const [st, ch] = await Promise.all([api.getCommunityStats(), api.getCommunityChallenges()]);
        setStats(st);
        setChallenges(ch || []);
      } catch (err: any) {
        toast.error(err?.message || "Failed to load community metrics.");
      } finally {
        setLoading(false);
      }
    }
    loadCommunity();
  }, [toast]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setJoining(true);
    try {
      const res = await api.joinCommunity(inviteCode);
      setJoinSuccess(res.message);
      setInviteCode("");
      toast.success(res.message || "Joined community!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to join community.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      <Navbar
        title="Residential Community Energy Platform"
        subtitle="Collective conservation, monthly challenges & privacy-safe aggregated analytics"
      />

      {loading ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading community statistics...</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Participating Households
              </span>
              <div className="text-3xl font-black text-slate-900">
                {stats?.total_households_participating ?? 0}
              </div>
              <p className="text-xs text-slate-500">{stats?.community_name || "Community Cluster"}</p>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Collective Energy Saved
              </span>
              <div className="text-3xl font-black text-emerald-600">
                {formatKWh(stats?.collective_kwh_saved_this_month ?? 0)}
              </div>
              <p className="text-xs text-slate-500">{stats?.locality || "Andhra Pradesh"}</p>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Collective Money Saved
              </span>
              <div className="text-3xl font-black text-slate-900">
                {formatCurrency(stats?.collective_cost_saved_inr ?? 0)}
              </div>
              <p className="text-xs text-slate-500">Cumulative savings</p>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Collective CO₂ Avoided
              </span>
              <div className="text-3xl font-black text-teal-600">
                {stats?.collective_co2_avoided_kg ?? 0} kg
              </div>
              <p className="text-xs text-slate-500">CEA India baseline</p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900 text-slate-300 border border-slate-800 flex items-start gap-3 text-xs leading-relaxed">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-white block mb-0.5">Strict Household Data Privacy Guarantee</span>
              {stats?.privacy_guarantee}
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">Join a Residential Community</h3>
              <p className="text-xs text-slate-500">
                Enter the invitation code provided by your housing society administrator
              </p>
            </div>

            <form onSubmit={handleJoin} className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                required
                placeholder="e.g. AP-GREEN-26"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={joining}
                className="whitespace-nowrap px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50"
              >
                {joining ? "Joining..." : "Join Community"}
              </button>
            </form>
          </div>

          {joinSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{joinSuccess}</span>
            </div>
          )}

          <div className="space-y-4">
            <h3 className="font-bold text-base text-slate-900">Active Conservation Challenges</h3>
            {challenges.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-400">
                No active challenges currently listed.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {challenges.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                          {ch.badge || "Challenge"}
                        </span>
                        <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> {ch.days_left ?? 14} days left
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900">{ch.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{ch.description}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-600">Target: -{ch.target_reduction_percent}%</span>
                      <span className="text-slate-400 font-medium">{ch.participants_count ?? 0} joined</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
