"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Eye,
  EyeOff,
  Home,
  IdCard,
  Lock,
  Sparkles,
  UserCheck,
  UserPlus,
  Wand2,
  Zap,
} from "lucide-react";
import { authService, RememberedUserId } from "@/lib/auth-service";
import { useToast } from "@/components/toast-provider";

type AuthTab = "signin" | "create";
type CreationOption = "quick" | "full";
type StarterTemplate = "blank" | "appliances_only" | "ap_sample";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();

  // Active tab: Sign In vs Create New User
  const [activeTab, setActiveTab] = useState<AuthTab>("signin");

  // Sign-In state
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberedIds, setRememberedIds] = useState<RememberedUserId[]>([]);
  const [justCreatedBanner, setJustCreatedBanner] = useState<{
    userId: string;
    fullName: string;
    starterTemplate: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Create-User state (inside Login system)
  const [creationOption, setCreationOption] = useState<CreationOption>("quick");
  const [starterTemplate, setStarterTemplate] = useState<StarterTemplate>("blank");
  const [newUserId, setNewUserId] = useState("");
  const [idCheck, setIdCheck] = useState<{ available: boolean; reason: string } | null>(null);
  const [checkingId, setCheckingId] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [provider, setProvider] = useState("APSPDCL");
  const [householdType, setHouseholdType] = useState("apartment");
  const [stateName, setStateName] = useState("Andhra Pradesh");
  const [city, setCity] = useState("Vijayawada");
  const [members, setMembers] = useState(4);
  const [sanctionedLoad, setSanctionedLoad] = useState(2.0);
  const [budget, setBudget] = useState(2500);
  const [consumerNumber, setConsumerNumber] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRememberedIds(authService.getRememberedUserIds());
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get("mode");
      const uid = params.get("uid");
      if (mode === "create" || mode === "register") {
        setActiveTab("create");
      }
      if (uid) {
        setActiveTab("signin");
        setIdentifier(uid);
        setJustCreatedBanner({
          userId: uid,
          fullName: params.get("name") || "New Household",
          starterTemplate: "blank",
        });
      }
    }
  }, []);

  const handleGenerateUserId = async () => {
    setErrorMsg(null);
    try {
      const prefix = provider.startsWith("AP") ? `VOLT-${provider.slice(0, 4)}` : "VOLT-IN";
      const suggested = await authService.suggestUserId(prefix);
      setNewUserId(suggested);
      setIdCheck({ available: true, reason: "User ID is available." });
    } catch (err: any) {
      const fallbackId = `VOLT-AP-${Math.floor(1000 + Math.random() * 9000)}`;
      setNewUserId(fallbackId);
      toast.info(err?.message || "Generated local User ID suggestion.");
    }
  };

  const handleUserIdBlurOrCheck = async (value: string) => {
    const clean = value.trim();
    if (!clean) {
      setIdCheck(null);
      return;
    }
    setCheckingId(true);
    try {
      const res = await authService.checkUserId(clean);
      setIdCheck(res);
    } finally {
      setCheckingId(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setErrorMsg("Please enter your User ID (or email) and password.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const profile = await authService.loginWithUserId(identifier, password);
      toast.success(`Signed in as ${profile.userId || profile.fullName}`);
      router.push("/dashboard");
    } catch (err: any) {
      const msg = err?.message || "Invalid User ID or password.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Password and confirmation password do not match.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const created = await authService.createLocalUser({
        userId: newUserId.trim() || undefined,
        fullName,
        email: email.trim() || undefined,
        password: newPassword,
        provider,
        householdType,
        state: stateName,
        city,
        members,
        sanctionedLoad,
        budget,
        consumerNumber: consumerNumber.trim() || undefined,
        starterTemplate,
      });

      setRememberedIds(authService.getRememberedUserIds());
      setJustCreatedBanner({
        userId: created.userId,
        fullName: created.fullName,
        starterTemplate: created.starterTemplate,
      });
      setIdentifier(created.userId);
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setActiveTab("signin");
      toast.success(`Account created! Sign in with your User ID: ${created.userId}`);
    } catch (err: any) {
      const msg = err?.message || "Failed to create new user.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCreatedId = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedId(true);
      toast.info(`Copied User ID: ${uid}`);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {}
  };

  const handleDemoLogin = () => {
    authService.loginDemo();
    toast.info("Entered APSPDCL Demo Sandbox mode.");
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center">
        <Link href="/" className="inline-flex items-center gap-2 mb-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Zap className="w-6 h-6 fill-emerald-400" />
          </div>
          <span className="font-extrabold text-2xl text-white tracking-tight">VoltOptima</span>
        </Link>
        <h2 className="text-2xl font-bold text-white tracking-tight">
          {activeTab === "signin" ? "Sign in with your User ID" : "Create a New VoltOptima User"}
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          {activeTab === "signin"
            ? "Use your registered User ID (or email) and password to access your isolated workspace."
            : "Choose quick User ID signup or full household onboarding — then log in with your User ID."}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="bg-slate-800/85 border border-slate-700/80 shadow-2xl rounded-2xl overflow-hidden backdrop-blur-sm">
          {/* Primary Mode Tabs inside Login System */}
          <div className="grid grid-cols-2 border-b border-slate-700/80 bg-slate-900/60">
            <button
              type="button"
              onClick={() => {
                setActiveTab("signin");
                setErrorMsg(null);
              }}
              className={`py-3.5 px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors border-b-2 ${
                activeTab === "signin"
                  ? "border-emerald-500 text-emerald-400 bg-slate-800/70"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <IdCard className="w-4 h-4" />
              <span>Sign In by User ID</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("create");
                setErrorMsg(null);
              }}
              className={`py-3.5 px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors border-b-2 ${
                activeTab === "create"
                  ? "border-emerald-500 text-emerald-400 bg-slate-800/70"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Create New User</span>
            </button>
          </div>

          <div className="py-7 px-6 sm:px-8 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800/60 flex items-center gap-2 text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {activeTab === "signin" ? (
              <>
                {justCreatedBanner && (
                  <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-700/70 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>New User Created ({justCreatedBanner.fullName})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCreatedId(justCreatedBanner.userId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-900/80 hover:bg-emerald-800 text-[11px] font-semibold text-emerald-200"
                      >
                        {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId ? "Copied" : "Copy ID"}</span>
                      </button>
                    </div>
                    <p className="text-xs text-slate-200">
                      Your User ID is{" "}
                      <code className="px-2 py-0.5 rounded bg-slate-900 border border-emerald-600/60 font-mono font-bold text-emerald-300">
                        {justCreatedBanner.userId}
                      </code>
                      . Enter your password below to log in.
                    </p>
                  </div>
                )}

                {rememberedIds.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-400">
                      Recent User IDs on this device (click to select):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {rememberedIds.map((item) => (
                        <button
                          key={item.userId}
                          type="button"
                          onClick={() => setIdentifier(item.userId)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors flex items-center gap-1.5 ${
                            identifier.toLowerCase() === item.userId.toLowerCase()
                              ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                              : "bg-slate-900/80 border-slate-700 text-slate-300 hover:border-slate-500"
                          }`}
                        >
                          <IdCard className="w-3 h-3 text-emerald-400" />
                          <span className="font-mono font-semibold">{item.userId}</span>
                          <span className="text-slate-400">({item.provider})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <form className="space-y-4" onSubmit={handleLogin}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      User ID or Email Address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                        <IdCard className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="VOLT-AP-4821 or consumer@example.com"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-300">Password</label>
                      <Link
                        href="/forgot-password"
                        className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-10 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-white"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50"
                  >
                    {loading ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Sign In with User ID</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                {/* Direct User Creation Options */}
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-white">Don&apos;t have a User ID yet?</p>
                    <p className="text-[11px] text-slate-400">
                      Create a new user instantly with custom/auto User ID or full household wizard.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("create");
                        setErrorMsg(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 text-emerald-300 text-xs font-bold transition-colors"
                    >
                      + Create New User
                    </button>
                    <Link
                      href="/register"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-medium"
                    >
                      Full Page
                    </Link>
                  </div>
                </div>
              </>
            ) : (
              /* TAB 2: CREATE NEW USER OPTIONS RIGHT INSIDE LOGIN SYSTEM */
              <form onSubmit={handleCreateUser} className="space-y-4">
                {/* Creation Mode Selector */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    1. Choose User Creation Option
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setCreationOption("quick")}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        creationOption === "quick"
                          ? "bg-emerald-500/15 border-emerald-500 text-white"
                          : "bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 mb-0.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Quick User ID</span>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        User ID + Name + Password (email optional)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCreationOption("full")}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        creationOption === "full"
                          ? "bg-emerald-500/15 border-emerald-500 text-white"
                          : "bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 mb-0.5">
                        <Home className="w-3.5 h-3.5" />
                        <span>Full Household</span>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Includes sanctioned load, city, budget &amp; meter no.
                      </p>
                    </button>

                    <Link
                      href="/register?mode=cloud"
                      className="p-2.5 rounded-xl border bg-slate-900/70 border-slate-700 text-slate-300 hover:border-sky-500/60 transition-colors block"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 mb-0.5">
                        <Cloud className="w-3.5 h-3.5" />
                        <span>Cloud Email</span>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Supabase cloud registration with email verify →
                      </p>
                    </Link>
                  </div>
                </div>

                {/* User ID Choice + Generate + Availability */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-300">
                      Choose Your Login User ID{" "}
                      <span className="text-slate-400 font-normal">(or auto-generate)</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateUserId}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>Generate ID</span>
                    </button>
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <IdCard className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={newUserId}
                      onChange={(e) => {
                        setNewUserId(e.target.value);
                        setIdCheck(null);
                      }}
                      onBlur={(e) => handleUserIdBlurOrCheck(e.target.value)}
                      placeholder="e.g. ravi_ap01 (leave blank to auto-assign VOLT-AP-XXXX)"
                      className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                    />
                  </div>
                  {checkingId && (
                    <p className="text-[11px] text-slate-400 mt-1">Checking User ID availability...</p>
                  )}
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

                {/* Core Profile Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Full Name *
                    </label>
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
                      Electricity DISCOM *
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="APSPDCL">APSPDCL (Southern Power AP)</option>
                      <option value="APCPDCL">APCPDCL (Central Power AP)</option>
                      <option value="APEPDCL">APEPDCL (Eastern Power AP)</option>
                      <option value="MSEDCL">MSEDCL (Maharashtra)</option>
                      <option value="BESCOM">BESCOM (Karnataka)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Password (min 6 chars) *
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Create password"
                        className="w-full px-3 pr-9 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-white"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                {creationOption === "full" && (
                  <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-700/80 space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      Household &amp; Tariff Parameters
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Email (Optional)
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="ravi@example.com"
                          className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Consumer Service No. (Optional)
                        </label>
                        <input
                          type="text"
                          value={consumerNumber}
                          onChange={(e) => setConsumerNumber(e.target.value)}
                          placeholder="10234567890"
                          className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          State
                        </label>
                        <select
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        >
                          <option value="Andhra Pradesh">Andhra Pradesh</option>
                          <option value="Telangana">Telangana</option>
                          <option value="Karnataka">Karnataka</option>
                          <option value="Maharashtra">Maharashtra</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          City
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Load (kW)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          max="50"
                          value={sanctionedLoad}
                          onChange={(e) => setSanctionedLoad(parseFloat(e.target.value) || 2.0)}
                          className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Budget (₹)
                        </label>
                        <input
                          type="number"
                          step="100"
                          min="500"
                          value={budget}
                          onChange={(e) => setBudget(parseFloat(e.target.value) || 2500)}
                          className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Household Type
                        </label>
                        <select
                          value={householdType}
                          onChange={(e) => setHouseholdType(e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        >
                          <option value="apartment">Apartment</option>
                          <option value="independent_house">Independent House</option>
                          <option value="villa">Villa</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Members
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={members}
                          onChange={(e) => setMembers(parseInt(e.target.value, 10) || 4)}
                          className="w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Starter Data Setup Options */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    2. Starter Workspace Option
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      {
                        id: "blank" as StarterTemplate,
                        title: "Blank Workspace",
                        desc: "Start empty; upload your own bills/CSV",
                      },
                      {
                        id: "appliances_only" as StarterTemplate,
                        title: "Starter Appliances",
                        desc: "Pre-load AC, Fridge, Fans & Geyser",
                      },
                      {
                        id: "ap_sample" as StarterTemplate,
                        title: "4-Month Sample Pack",
                        desc: "Private sample AP bills + appliances",
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStarterTemplate(opt.id)}
                        className={`p-2.5 rounded-xl border text-left transition-colors ${
                          starterTemplate === opt.id
                            ? "bg-emerald-500/15 border-emerald-500 text-white"
                            : "bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          <Database className="w-3 h-3 text-emerald-400" />
                          <span>{opt.title}</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Create User Account &amp; Proceed to User ID Login</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Demo Sandbox Section */}
            <div className="space-y-3 pt-1">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-700" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-slate-800 px-2 text-slate-400 font-semibold tracking-wider">
                    Or Try Shared Evaluation Demo
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loading}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-900 hover:bg-slate-700/60 border border-slate-700 text-left text-xs transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold text-white block">Launch AP Demo Sandbox</span>
                    <span className="text-[10px] text-slate-400">
                      Shared demo account (4 months bills + 4 appliances)
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800/40 shrink-0">
                  Enter Demo
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
