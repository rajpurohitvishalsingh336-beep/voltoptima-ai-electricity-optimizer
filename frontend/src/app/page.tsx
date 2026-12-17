import Link from "next/link";
import { Zap, ShieldCheck, Cpu, TrendingUp, Bot, Users, Leaf, ArrowRight, CheckCircle2 } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-white">
      {/* Top Navigation */}
      <header className="h-20 border-b border-slate-800/80 px-8 flex items-center justify-between max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Zap className="w-6 h-6 fill-emerald-400" />
          </div>
          <div>
            <span className="font-extrabold text-xl text-white tracking-tight">AI Electricity Consumption Optimizer</span>
            <span className="hidden sm:inline-block ml-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800/50 uppercase tracking-wider">
              B.Tech CSE Project
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm font-semibold text-slate-300 hover:text-white transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold shadow-lg shadow-emerald-500/25 transition-all"
          >
            <span>Get Started</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-950/60 border border-emerald-700/50 text-emerald-400 text-xs font-semibold mb-8 animate-fade-in">
          <ShieldCheck className="w-4 h-4" />
          <span>Production-Quality • Verified Mathematical Accuracy • Zero Fabricated Readings</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-[1.15] max-w-4xl mb-6">
          Intelligent Electricity Management <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-green-400">
            Powered by AI & Real Tariffs
          </span>
        </h1>

        <p className="text-lg text-slate-400 max-w-2xl mb-10 leading-relaxed">
          Analyze electricity bills with mathematical validation, predict upcoming usage with machine learning, 
          estimate appliance running costs, simulate usage adjustments, and chat with an AI assistant grounded in your verified data.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 mb-20">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-base shadow-xl shadow-emerald-500/25 transition-all hover:scale-102"
          >
            <span>Launch Live Platform</span>
            <ArrowRight className="w-5 h-5" />
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-base transition-all"
          >
            <span>Register Household</span>
          </Link>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left w-full">
          <div className="p-6 rounded-2xl bg-slate-800/40 border border-slate-800 hover:border-emerald-500/30 transition-all">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4">
              <Cpu className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-lg text-white mb-2">Smart Bill OCR & Validation</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Upload PDF or image bills. Our engine extracts units, itemized charges, verifies meter reading consistency, and highlights discrepancy warnings.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-800/40 border border-slate-800 hover:border-emerald-500/30 transition-all">
            <div className="w-10 h-10 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400 mb-4">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-lg text-white mb-2">Machine Learning Forecasting</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Random Forest Regressor evaluated with MAE & RMSE. Predicts next month&apos;s units, costs, and flags budget exceedance risks transparently.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-800/40 border border-slate-800 hover:border-emerald-500/30 transition-all">
            <div className="w-10 h-10 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 mb-4">
              <Bot className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-lg text-white mb-2">Grounded AI Energy Assistant</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Ask natural language questions. The AI answers strictly using your verified bills, appliances, and tariff slabs without hallucinations.
            </p>
          </div>
        </div>

        {/* Real-world Impact Callout */}
        <div className="mt-16 w-full p-8 rounded-3xl bg-gradient-to-br from-emerald-950/40 to-slate-900 border border-emerald-800/30 flex flex-col md:flex-row items-center justify-between gap-6 text-left">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <Leaf className="w-4 h-4" />
              <span>Standardized Environmental Science</span>
            </div>
            <h4 className="text-xl font-extrabold text-white">Central Electricity Authority (CEA) Emission Standards</h4>
            <p className="text-sm text-slate-400 max-w-xl">
              Calculates CO2 emissions avoided based on the official Indian grid emission baseline (0.820 kg CO2/kWh) and tree-year absorption metrics.
            </p>
          </div>
          <Link
            href="/login"
            className="whitespace-nowrap px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm transition-all"
          >
            Access Dashboard
          </Link>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-6 px-8 text-center text-xs text-slate-500">
        AI Electricity Consumption Optimizer • B.Tech Computer Science Final Year Project • Supabase PostgreSQL • Next.js App Router • FastAPI
      </footer>
    </div>
  );
}
