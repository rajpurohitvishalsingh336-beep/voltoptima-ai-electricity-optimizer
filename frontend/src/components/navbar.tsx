"use client";

import { useEffect, useState } from "react";
import { MapPin, Menu, Sparkles } from "lucide-react";
import Link from "next/link";
import { authService } from "@/lib/auth-service";

export function Navbar({
  title,
  subtitle,
  onMenuClick,
}: {
  title: string;
  subtitle?: string;
  onMenuClick?: () => void;
}) {
  const [userName, setUserName] = useState("AP Consumer");
  const [provider, setProvider] = useState("APSPDCL");

  useEffect(() => {
    const u = authService.getCurrentUser();
    if (u?.fullName) setUserName(u.fullName);
    if (u?.provider) setProvider(u.provider);
  }, []);

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join("") || "AP";

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between sticky top-0 z-30 shadow-xs gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-base md:text-lg font-bold text-slate-900 tracking-tight truncate">
            {title}
          </h1>
          {subtitle && <p className="text-xs text-slate-500 truncate hidden sm:block">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center gap-3 md:gap-4 shrink-0">
        <Link
          href="/upload"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold border border-emerald-200 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span className="hidden sm:inline">+ Upload AP Bill</span>
          <span className="sm:hidden">Upload</span>
        </Link>

        <div className="h-4 w-px bg-slate-200 hidden sm:block" />

        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
            {initials}
          </div>
          <div className="hidden sm:block text-left text-xs">
            <span className="font-semibold text-slate-800 block max-w-[140px] truncate">{userName}</span>
            <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-0.5">
              <MapPin className="w-2.5 h-2.5" /> {provider} (APERC 2026-27)
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
