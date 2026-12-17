import { supabase } from "./supabase/client";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  householdType?: string;
  state?: string;
  provider?: string;
  sanctionedLoad?: number;
  monthlyBudget?: number;
  requiresConfirmation?: boolean;
}

export const authService = {
  async login(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error("Email and password are required.");
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error || !data?.user || !data?.session) {
      throw new Error(error?.message || "Invalid email or password.");
    }

    const meta = data.user.user_metadata || {};
    const profile: UserProfile = {
      id: data.user.id,
      email: data.user.email || cleanEmail,
      fullName: meta.full_name || cleanEmail.split("@")[0],
      householdType: meta.household_type || "apartment",
      state: meta.state || "Andhra Pradesh",
      provider: meta.electricity_provider || "APSPDCL",
      sanctionedLoad: Number(meta.sanctioned_load_kw || 2.0),
      monthlyBudget: Number(meta.monthly_budget || 2500),
    };

    if (typeof window !== "undefined") {
      localStorage.removeItem("volt_auth_token");
      localStorage.setItem("volt_user_email", profile.email);
      localStorage.setItem("volt_user_name", profile.fullName);
      localStorage.setItem("volt_user_provider", profile.provider || "APSPDCL");
      localStorage.setItem("volt_user_state", profile.state || "Andhra Pradesh");
      localStorage.setItem("volt_guest_session", "false");
    }

    return profile;
  },

  async register(profileData: {
    fullName: string;
    email: string;
    password: string;
    householdType: string;
    state: string;
    provider: string;
    members: number;
    budget: number;
    sanctionedLoad: number;
  }): Promise<UserProfile> {
    const cleanEmail = profileData.email.trim().toLowerCase();
    if (!cleanEmail || !profileData.password || profileData.password.length < 6) {
      throw new Error("Please provide a valid email and a password of at least 6 characters.");
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: profileData.password,
      options: {
        data: {
          full_name: profileData.fullName.trim(),
          household_type: profileData.householdType,
          state: profileData.state,
          electricity_provider: profileData.provider,
          num_members: profileData.members,
          monthly_budget: profileData.budget,
          sanctioned_load_kw: profileData.sanctionedLoad,
        },
      },
    });

    if (error) {
      throw new Error(error.message || "Registration failed.");
    }

    const requiresConfirmation = !data.session;
    const profile: UserProfile = {
      id: data.user?.id || "",
      email: cleanEmail,
      fullName: profileData.fullName.trim(),
      householdType: profileData.householdType,
      state: profileData.state,
      provider: profileData.provider,
      sanctionedLoad: profileData.sanctionedLoad,
      monthlyBudget: profileData.budget,
      requiresConfirmation,
    };

    if (typeof window !== "undefined" && data.session) {
      localStorage.removeItem("volt_auth_token");
      localStorage.setItem("volt_user_email", cleanEmail);
      localStorage.setItem("volt_user_name", profile.fullName);
      localStorage.setItem("volt_user_provider", profileData.provider);
      localStorage.setItem("volt_user_state", profileData.state);
      localStorage.setItem("volt_guest_session", "false");
    }

    return profile;
  },

  loginDemo(): UserProfile {
    const profile: UserProfile = {
      id: "00000000-0000-0000-0000-000000000001",
      email: "demo.consumer@electricity-ai.org",
      fullName: "AP Demo Consumer",
      householdType: "apartment",
      state: "Andhra Pradesh",
      provider: "APSPDCL",
      sanctionedLoad: 2.0,
      monthlyBudget: 2500,
    };

    if (typeof window !== "undefined") {
      localStorage.setItem("volt_auth_token", "demo-token");
      localStorage.setItem("volt_user_email", profile.email);
      localStorage.setItem("volt_user_name", profile.fullName);
      localStorage.setItem("volt_user_provider", "APSPDCL");
      localStorage.setItem("volt_user_state", "Andhra Pradesh");
      localStorage.setItem("volt_guest_session", "true");
    }

    return profile;
  },

  async logout(): Promise<void> {
    if (typeof window !== "undefined") {
      localStorage.removeItem("volt_auth_token");
      localStorage.removeItem("volt_user_email");
      localStorage.removeItem("volt_user_name");
      localStorage.removeItem("volt_user_provider");
      localStorage.removeItem("volt_user_state");
      localStorage.removeItem("volt_guest_session");
    }
    try {
      await supabase.auth.signOut();
    } catch {}
  },

  getCurrentUser(): { email?: string; fullName?: string; provider?: string; isDemo?: boolean } | null {
    if (typeof window === "undefined") return null;
    const email = localStorage.getItem("volt_user_email");
    if (!email) return null;
    return {
      email,
      fullName: localStorage.getItem("volt_user_name") || email.split("@")[0],
      provider: localStorage.getItem("volt_user_provider") || "APSPDCL",
      isDemo: localStorage.getItem("volt_guest_session") === "true",
    };
  },
};
