"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { supabase } from "@/lib/supabase/client";
import { Menu, Zap } from "lucide-react";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | undefined>();
  const [userName, setUserName] = useState<string | undefined>();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    async function checkAuth() {
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.user?.email) {
          const email = data.session.user.email;
          const name = data.session.user.user_metadata?.full_name || email.split("@")[0];
          setUserEmail(email);
          setUserName(name);
          if (typeof window !== "undefined") {
            localStorage.setItem("volt_user_email", email);
            localStorage.setItem("volt_user_name", name);
            localStorage.setItem("volt_guest_session", "false");
          }
          setLoading(false);
          return;
        }
      } catch {}

      if (typeof window !== "undefined" && localStorage.getItem("volt_guest_session") === "true") {
        setUserEmail("demo.consumer@electricity-ai.org");
        setUserName("AP Demo Consumer");
        setLoading(false);
        return;
      }

      router.push("/login");
    }
    checkAuth();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-emerald-400 font-medium">Connecting to VoltOptima Energy Platform...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        userEmail={userEmail}
        userName={userName}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div className="flex-1 md:ml-64 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <div className="md:hidden h-14 bg-slate-900 text-white px-4 flex items-center justify-between sticky top-0 z-30 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-emerald-400 fill-emerald-400" />
            <span className="font-bold text-sm">VoltOptima</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        <main className="flex-1 p-4 sm:p-6 md:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
