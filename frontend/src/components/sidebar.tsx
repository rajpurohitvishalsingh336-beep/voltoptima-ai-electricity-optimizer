"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Cpu,
  FileText,
  LayoutDashboard,
  Leaf,
  LogOut,
  ReceiptText,
  ScanSearch,
  Settings,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
  UploadCloud,
  Users,
  X,
  Zap,
} from "lucide-react";
import { authService } from "@/lib/auth-service";

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Bill & CSV Upload", href: "/upload", icon: UploadCloud, badge: "OCR" },
  { name: "Bill Intelligence", href: "/bill-intelligence", icon: ScanSearch, badge: "AI" },
  { name: "Appliances", href: "/appliances", icon: Cpu },
  { name: "Optimization Goals", href: "/optimization-goals", icon: Target, badge: "DSA" },
  { name: "ML & Predictions", href: "/predictions", icon: TrendingUp, badge: "ML" },
  { name: "Savings Simulator", href: "/simulator", icon: Sliders },
  { name: "Recommendations", href: "/recommendations", icon: Sparkles },
  { name: "AI Assistant", href: "/assistant", icon: Bot, badge: "AI" },
  { name: "Electricity Bills", href: "/bills", icon: ReceiptText },
  { name: "Analysis Report", href: "/reports", icon: FileText },
  { name: "Community", href: "/community", icon: Users },
  { name: "Environmental", href: "/environmental", icon: Leaf },
  { name: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar({
  userEmail,
  userName,
  userId,
  mobileOpen = false,
  onClose,
}: {
  userEmail?: string;
  userName?: string;
  userId?: string;
  mobileOpen?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await authService.logout();
    router.push("/login");
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col h-screen fixed left-0 top-0 z-50 select-none transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800 bg-slate-950/40">
          <Link href="/dashboard" className="flex items-center gap-3" onClick={onClose}>
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Zap className="w-5 h-5 fill-emerald-400" />
            </div>
            <div>
              <span className="font-bold text-base text-white tracking-tight">VoltOptima</span>
              <span className="block text-[10px] text-emerald-400 uppercase tracking-widest font-semibold">
                AI Energy Engine
              </span>
            </div>
          </Link>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="md:hidden text-slate-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1" aria-label="Sidebar Navigation">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={onClose}
                className={`flex items-center justify-between px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-emerald-600 text-white shadow-sm shadow-emerald-900/30 font-semibold"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-400"}`} />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                      isActive
                        ? "bg-emerald-700 text-white"
                        : "bg-emerald-950 text-emerald-400 border border-emerald-800/40"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/30">
          <div className="flex items-center justify-between mb-3">
            <div className="truncate pr-2">
              <p className="text-xs font-bold text-white truncate">
                {userName || userEmail || "Consumer Account"}
              </p>
              {userId && (
                <p className="text-[10px] font-mono text-emerald-300 truncate">
                  ID: {userId}
                </p>
              )}
              <p className="text-[10px] text-emerald-400 font-medium truncate">
                {userEmail || "AP Domestic Account"}
              </p>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-950/20 rounded-lg border border-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
