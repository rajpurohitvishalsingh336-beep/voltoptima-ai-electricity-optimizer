import { supabase } from "./supabase/client";

const API_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL || "http://localhost:8000/api/v1";
const SAVED_IDS_KEY = "volt_saved_user_ids";

export interface RememberedUserId {
  userId: string;
  fullName: string;
  provider: string;
}

export interface UserProfile {
  id: string;
  userId?: string;
  email: string;
  fullName: string;
  householdType?: string;
  state?: string;
  city?: string;
  provider?: string;
  sanctionedLoad?: number;
  monthlyBudget?: number;
  requiresConfirmation?: boolean;
  authMode?: "local" | "supabase" | "demo";
}

function saveRememberedUserId(entry: RememberedUserId): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(SAVED_IDS_KEY);
    const list: RememberedUserId[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter(
      (item) => item.userId.toLowerCase() !== entry.userId.toLowerCase()
    );
    const updated = [entry, ...filtered].slice(0, 5);
    localStorage.setItem(SAVED_IDS_KEY, JSON.stringify(updated));
  } catch {}
}

export const authService = {
  getRememberedUserIds(): RememberedUserId[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(SAVED_IDS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  async suggestUserId(prefix = "VOLT-AP"): Promise<string> {
    const res = await fetch(
      `${API_BASE_URL}/auth/suggest-user-id?prefix=${encodeURIComponent(prefix)}`
    );
    if (!res.ok) {
      throw new Error("Could not generate User ID. Check if backend is running.");
    }
    const data = await res.json();
    return data.user_id;
  },

  async checkUserId(userId: string): Promise<{ available: boolean; reason: string }> {
    const res = await fetch(
      `${API_BASE_URL}/auth/check-user-id?user_id=${encodeURIComponent(userId)}`
    );
    if (!res.ok) {
      return { available: false, reason: "Unable to verify User ID right now." };
    }
    return res.json();
  },

  async createLocalUser(payload: {
    userId?: string;
    fullName: string;
    email?: string;
    password: string;
    householdType?: string;
    state?: string;
    city?: string;
    provider?: string;
    members?: number;
    budget?: number;
    sanctionedLoad?: number;
    consumerNumber?: string;
    starterTemplate?: "blank" | "appliances_only" | "ap_sample";
  }): Promise<{
    userId: string;
    fullName: string;
    email: string;
    provider: string;
    starterTemplate: string;
    message: string;
  }> {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: payload.userId?.trim() || null,
        full_name: payload.fullName.trim(),
        email: payload.email?.trim() || null,
        password: payload.password,
        household_type: payload.householdType || "apartment",
        state: payload.state || "Andhra Pradesh",
        city: payload.city?.trim() || "Vijayawada",
        electricity_provider: payload.provider || "APSPDCL",
        num_members: payload.members || 4,
        monthly_budget: payload.budget ?? 2500,
        sanctioned_load_kw: payload.sanctionedLoad || 2.0,
        consumer_number: payload.consumerNumber?.trim() || null,
        starter_template: payload.starterTemplate || "blank",
      }),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.detail || "Failed to create user account.");
    }

    const createdUserId: string = body.user_id || body.user?.user_id;
    const provider = body.user?.electricity_provider || payload.provider || "APSPDCL";
    const fullName = body.user?.full_name || payload.fullName.trim();

    saveRememberedUserId({
      userId: createdUserId,
      fullName,
      provider,
    });

    return {
      userId: createdUserId,
      fullName,
      email: body.user?.email || "",
      provider,
      starterTemplate: body.starter_template || "blank",
      message: body.message || `User ${createdUserId} created. Sign in with your User ID.`,
    };
  },

  async loginWithUserId(identifier: string, password: string): Promise<UserProfile> {
    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier || !password) {
      throw new Error("Please enter your User ID (or email) and password.");
    }

    // 1. Authenticate against local User ID registry
    let backendAuthFailedMsg = "";
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: cleanIdentifier, password }),
      });
      if (res.ok) {
        const data = await res.json();
        const u = data.user || {};
        const profile: UserProfile = {
          id: u.id,
          userId: u.user_id || cleanIdentifier,
          email: u.email || "",
          fullName: u.full_name || u.user_id || cleanIdentifier,
          householdType: u.household_type || "apartment",
          state: u.state || "Andhra Pradesh",
          city: u.city || "Vijayawada",
          provider: u.electricity_provider || "APSPDCL",
          sanctionedLoad: Number(u.sanctioned_load_kw || 2.0),
          monthlyBudget: Number(u.monthly_budget || 2500),
          authMode: "local",
        };

        if (typeof window !== "undefined") {
          localStorage.setItem("volt_auth_token", data.access_token);
          localStorage.setItem("volt_auth_mode", "local");
          localStorage.setItem("volt_user_id", profile.userId || cleanIdentifier);
          localStorage.setItem("volt_user_email", profile.email || profile.userId || "");
          localStorage.setItem("volt_user_name", profile.fullName);
          localStorage.setItem("volt_user_provider", profile.provider || "APSPDCL");
          localStorage.setItem("volt_user_state", profile.state || "Andhra Pradesh");
          localStorage.setItem("volt_guest_session", "false");
        }

        saveRememberedUserId({
          userId: profile.userId || cleanIdentifier,
          fullName: profile.fullName,
          provider: profile.provider || "APSPDCL",
        });

        return profile;
      }

      const errBody = await res.json().catch(() => ({}));
      backendAuthFailedMsg = errBody.detail || "Invalid User ID or password.";
    } catch {
      backendAuthFailedMsg = "Could not reach backend authentication service.";
    }

    // 2. If identifier looks like an email and isn't in local store, try Supabase Cloud Auth
    if (cleanIdentifier.includes("@")) {
      return this.loginSupabase(cleanIdentifier, password);
    }

    throw new Error(backendAuthFailedMsg || "Invalid User ID or password.");
  },

  async loginSupabase(email: string, password: string): Promise<UserProfile> {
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
      userId: meta.user_id || data.user.id,
      email: data.user.email || cleanEmail,
      fullName: meta.full_name || cleanEmail.split("@")[0],
      householdType: meta.household_type || "apartment",
      state: meta.state || "Andhra Pradesh",
      provider: meta.electricity_provider || "APSPDCL",
      sanctionedLoad: Number(meta.sanctioned_load_kw || 2.0),
      monthlyBudget: Number(meta.monthly_budget || 2500),
      authMode: "supabase",
    };

    if (typeof window !== "undefined") {
      localStorage.removeItem("volt_auth_token");
      localStorage.setItem("volt_auth_mode", "supabase");
      localStorage.setItem("volt_user_id", profile.userId || profile.id);
      localStorage.setItem("volt_user_email", profile.email);
      localStorage.setItem("volt_user_name", profile.fullName);
      localStorage.setItem("volt_user_provider", profile.provider || "APSPDCL");
      localStorage.setItem("volt_user_state", profile.state || "Andhra Pradesh");
      localStorage.setItem("volt_guest_session", "false");
    }

    return profile;
  },

  async login(identifier: string, password: string): Promise<UserProfile> {
    return this.loginWithUserId(identifier, password);
  },

  async register(profileData: {
    userId?: string;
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
          user_id: profileData.userId?.trim() || undefined,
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
      userId: profileData.userId?.trim() || data.user?.id || "",
      email: cleanEmail,
      fullName: profileData.fullName.trim(),
      householdType: profileData.householdType,
      state: profileData.state,
      provider: profileData.provider,
      sanctionedLoad: profileData.sanctionedLoad,
      monthlyBudget: profileData.budget,
      requiresConfirmation,
      authMode: "supabase",
    };

    if (typeof window !== "undefined" && data.session) {
      localStorage.removeItem("volt_auth_token");
      localStorage.setItem("volt_auth_mode", "supabase");
      localStorage.setItem("volt_user_id", profile.userId || profile.id);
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
      userId: "DEMO-AP-001",
      email: "demo.consumer@electricity-ai.org",
      fullName: "AP Demo Consumer",
      householdType: "apartment",
      state: "Andhra Pradesh",
      provider: "APSPDCL",
      sanctionedLoad: 2.0,
      monthlyBudget: 2500,
      authMode: "demo",
    };

    if (typeof window !== "undefined") {
      localStorage.setItem("volt_auth_token", "demo-token");
      localStorage.setItem("volt_auth_mode", "demo");
      localStorage.setItem("volt_user_id", "DEMO-AP-001");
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
      localStorage.removeItem("volt_auth_mode");
      localStorage.removeItem("volt_user_id");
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

  getCurrentUser(): {
    userId?: string;
    email?: string;
    fullName?: string;
    provider?: string;
    isDemo?: boolean;
    authMode?: string;
  } | null {
    if (typeof window === "undefined") return null;
    const userId = localStorage.getItem("volt_user_id") || undefined;
    const email = localStorage.getItem("volt_user_email") || undefined;
    const token = localStorage.getItem("volt_auth_token") || undefined;
    if (!email && !userId && !token) return null;
    return {
      userId,
      email: email || userId,
      fullName: localStorage.getItem("volt_user_name") || userId || email?.split("@")[0],
      provider: localStorage.getItem("volt_user_provider") || "APSPDCL",
      isDemo: localStorage.getItem("volt_guest_session") === "true",
      authMode: localStorage.getItem("volt_auth_mode") || undefined,
    };
  },
};