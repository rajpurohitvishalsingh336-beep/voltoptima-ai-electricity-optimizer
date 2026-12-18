"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Database,
  IdCard,
  Wand2,
  Zap,
} from "lucide-react";
import { authService } from "@/lib/auth-service";
import { useToast } from "@/components/toast-provider";

export default function RegisterPage() {
  const router = useRouter();
  const toast = useToast();

  const [accountMode, setAccountMode] = useState<"local" | "cloud">("local");
  const [userId, setUserId] = useState("");
  const [idCheck, setIdCheck] = useState<{ available: boolean; reason: string } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [householdType, setHouseholdType] = useState("apartment");
  const [state, setState] = useState("Andhra Pradesh");
  const [provider, setProvider] = useState("APSPDCL");
  const [members, setMembers] = useState(4);
  const [budget, setBudget] = useState(2500);
  const [sanctionedLoad, setSanctionedLoad] = useState(2.0);
  const [starterTemplate, setStarterTemplate] = useState<"blank" | "appliances_only" | "ap_sample">("blank");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmMsg, setConfirmMsg] = useState<string | null>(null);
  const [createdUid, setCreatedUid] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const mode = new URLSearchParams(window.location.search).get("mode");
      if (mode === "cloud") {
        setAccountMode("cloud");
      }
    }
  }, []);

  const handleSuggestId = async () => {
    try {
      const prefix = provider.startsWith("AP") ? `VOLT-${provider.slice(0, 4)}` : "VOLT-IN";
      const suggested = await authService.suggestUserId(prefix);
      setUserId(suggested);
      setIdCheck({ available: true, reason: "User ID is available." });
    } catch {
      setUserId(`VOLT-AP-${Math.floor(1000 + Math.random() * 9000)}`);
    }
  };

  const handleCheckId = async (val: string) => {
    const clean = val.trim();
    if (!clean) {
      setIdCheck(null);
      return;
    }
    const res = await authService.checkUserId(clean);
    setIdCheck(res);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !password) {
      setErrorMsg("Please enter your full name and password.");
      return;
    }
    if (accountMode === "cloud" && !email) {
      setErrorMsg("Email address is required for Supabase Cloud registration.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setConfirmMsg(null);
    setCreatedUid(null);

    try {
      if (accountMode === "local") {
        const created = await authService.createLocalUser({
          userId: userId.trim() || undefined,
          fullName,
          email: email.trim() || undefined,
          password,
          householdType,
          state,
          provider,
          members,
          budget,
          sanctionedLoad,
          starterTemplate,
        });
        setCreatedUid(created.userId);
        toast.success(`User created! Your User ID is ${created.userId}`);
      } else {
        const profile = await authService.register({
          userId: userId.trim() || undefined,
          fullName,
          email,
          password,
          householdType,
          state,
          provider,
          members,
          budget,
          sanctionedLoad,
        });

        if (profile.requiresConfirmation) {
          setConfirmMsg(
            `Cloud account created for ${profile.email}. Please check your email inbox to confirm your account before signing in.`
          );
          toast.info("Check your email to confirm your account.");
        } else {
          toast.success("Household account registered!");
          router.push(`/login?uid=${encodeURIComponent(profile.userId || profile.email)}`);
        }
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to register account.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center mb-6">
        <Link href="/" className="inline-flex items-center gap-2 mb-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Zap className="w-6 h-6 fill-emerald-400" />
          </div>
          <span className="font-extrabold text-2xl text-white tracking-tight">VoltOptima</span>
        </Link>
        <h2 className="text-2xl font-bold text-white tracking-tight">
          Consumer Registration &amp; User ID Setup
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Create your own User ID &amp; household profile, then sign in with your User ID.
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="bg-slate-800/80 border border-slate-700/80 p-8 shadow-2xl rounded-2xl backdrop-blur-sm space-y-5">
          {/* Registration Mode Selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setAccountMode("local")}
              className={`p-3 rounded-xl border text-left transition-colors ${
                accountMode === "local"
                  ? "bg-emerald-500/15 border-emerald-500 text-white"
                  : "bg-slate-900/70 border-slate-700 text-slate-300"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <IdCard className="w-4 h-4" />
                <span>User ID Account (Instant)</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Log in immediately using your User ID &amp; password
              </p>
            </button>

            <button
              type="button"
              onClick={() => setAccountMode("cloud")}
              className={`p-3 rounded-xl border text-left transition-colors ${
                accountMode === "cloud"
                  ? "bg-sky-500/15 border-sky-500 text-white"
                  : "bg-slate-900/70 border-slate-700 text-slate-300"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400">
                <Cloud className="w-4 h-4" />
                <span>Supabase Cloud Sync</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Email-verified cloud account for production
              </p>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800/60 flex items-center gap-2 text-rose-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {createdUid && (
            <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-700/70 space-y-3 text-emerald-100 text-xs">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>Account Created! Log in with your User ID</span>
              </div>
              <p>
                Your registered User ID is{" "}
                <code className="px-2 py-0.5 rounded bg-slate-900 border border-emerald-600/60 font-mono font-bold text-emerald-300">
                  {createdUid}
                </code>
              </p>
              <Link
                href={`/login?uid=${encodeURIComponent(createdUid)}&name=${encodeURIComponent(fullName)}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold transition-colors"
              >
                <span>Go to Sign In with User ID</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {confirmMsg && (
            <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-800/70 flex items-start gap-3 text-emerald-200 text-xs">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <p className="font-semibold mb-1">Confirm Your Email</p>
                <p>{confirmMsg}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            {/* User ID Picker */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-300">
                  Desired User ID{" "}
                  <span className="text-slate-400 font-normal">(blank = auto-generate)</span>
                </label>
                <button
                  type="button"
                  onClick={handleSuggestId}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Generate ID</span>
                </button>
              </div>
              <input
                type="text"
                value={userId}
                onChange={(e) => {
                  setUserId(e.target.value);
                  setIdCheck(null);
                }}
                onBlur={(e) => handleCheckId(e.target.value)}
                placeholder="e.g. ravi_ap01 or leave blank for VOLT-AP-XXXX"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
              {idCheck && (
                <p
                  className={`text-[11px] mt-1 font-medium ${
                    idCheck.available ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {idCheck.reason}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ravi Kumar"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Email Address {accountMode === "cloud" ? "*" : "(Optional)"}
                </label>
                <input
                  type="email"
                  required={accountMode === "cloud"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ravi@example.com"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Household Type</label>
                <select
                  value={householdType}
                  onChange={(e) => setHouseholdType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="apartment">Apartment</option>
                  <option value="independent_house">Independent House</option>
                  <option value="villa">Villa</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">State</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="Andhra Pradesh">Andhra Pradesh</option>
                  <option value="Telangana">Telangana</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Tamil Nadu">Tamil Nadu</option>
                  <option value="Maharashtra">Maharashtra</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Electricity Provider (DISCOM)
                </label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  <option value="APSPDCL">APSPDCL (Southern Power AP)</option>
                  <option value="APCPDCL">APCPDCL (Central Power AP)</option>
                  <option value="APEPDCL">APEPDCL (Eastern Power AP)</option>
                  <option value="MSEDCL">MSEDCL</option>
                  <option value="BESCOM">BESCOM</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Sanctioned Load (kW)</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="50"
                  value={sanctionedLoad}
                  onChange={(e) => setSanctionedLoad(parseFloat(e.target.value) || 2.0)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Household Members</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={members}
                  onChange={(e) => setMembers(parseInt(e.target.value, 10) || 4)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Monthly Budget (₹)</label>
                <input
                  type="number"
                  step="100"
                  min="500"
                  value={budget}
                  onChange={(e) => setBudget(parseFloat(e.target.value) || 2500)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {accountMode === "local" && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Starter Workspace Setup
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "blank" as const, label: "Blank Start" },
                    { id: "appliances_only" as const, label: "Starter Appliances" },
                    { id: "ap_sample" as const, label: "Sample AP Bills" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStarterTemplate(opt.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        starterTemplate === opt.id
                          ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                          : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
                      }`}
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>
                    {accountMode === "local"
                      ? "Create User Account & Get User ID"
                      : "Complete Cloud Registration"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-xs text-slate-400">
            Already have a User ID?{" "}
            <Link href="/login" className="font-medium text-emerald-400 hover:text-emerald-300">
              Sign In by User ID
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
