import { supabase } from "./supabase/client";

const API_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL || "http://localhost:8000/api/v1";

async function getBearerToken(): Promise<string | undefined> {
  if (typeof window !== "undefined") {
    const localToken = localStorage.getItem("volt_auth_token");
    if (localToken && localToken.startsWith("vlocal.")) {
      return localToken;
    }
  }

  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      return data.session.access_token;
    }
  } catch {}

  if (typeof window !== "undefined" && localStorage.getItem("volt_guest_session") === "true") {
    return "demo-token";
  }
  return undefined;
}

async function requestJSON<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getBearerToken();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Request failed (${res.status})` }));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  // Household Profile & Settings
  getHousehold: () => requestJSON("/household"),
  updateHousehold: (payload: any) =>
    requestJSON("/household", { method: "PUT", body: JSON.stringify(payload) }),

  // Electricity Bills & AI Bill Intelligence
  uploadBill(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    return requestJSON("/bills/upload", { method: "POST", body: formData });
  },
  confirmBill: (payload: any) =>
    requestJSON("/bills/confirm", { method: "POST", body: JSON.stringify(payload) }),
  addBillManual: (payload: any) =>
    requestJSON("/bills/manual", { method: "POST", body: JSON.stringify(payload) }),
  updateBill: (billId: string, payload: any) =>
    requestJSON(`/bills/${billId}`, { method: "PUT", body: JSON.stringify(payload) }),
  getBills: () => requestJSON("/bills"),
  getBillIntelligence: (billId: string) => requestJSON(`/bills/${billId}/intelligence`),
  deleteBill: (billId: string) => requestJSON(`/bills/${billId}`, { method: "DELETE" }),

  // Appliances & Reconciliation
  addAppliance: (payload: any) =>
    requestJSON("/appliances", { method: "POST", body: JSON.stringify(payload) }),
  updateAppliance: (appId: string, payload: any) =>
    requestJSON(`/appliances/${appId}`, { method: "PUT", body: JSON.stringify(payload) }),
  getAppliances: () => requestJSON("/appliances"),
  getReconciliation: () => requestJSON("/appliances/reconciliation"),
  deleteAppliance: (appId: string) => requestJSON(`/appliances/${appId}`, { method: "DELETE" }),

  // Analytics & Anomalies
  getAnalyticsOverview: () => requestJSON("/analytics/overview"),

  // Machine Learning Forecasting
  getForecast: () => requestJSON("/forecasting/predict"),

  // Energy Savings Simulator
  simulateSavings: (payload: any) =>
    requestJSON("/simulator/simulate", { method: "POST", body: JSON.stringify(payload) }),

  // Recommendations
  getRecommendations: () => requestJSON("/recommendations"),
  getAIRecommendations: () => requestJSON("/recommendations/ai-insights"),

  // AI Energy Assistant Chat
  sendChatMessage: (query: string, history: any[] = []) =>
    requestJSON("/chat/query", { method: "POST", body: JSON.stringify({ query, history }) }),
  getChatHistory: () => requestJSON("/chat/history"),
  clearChatHistory: () => requestJSON("/chat/history", { method: "DELETE" }),

  // Community
  getCommunityChallenges: () => requestJSON("/community/challenges"),
  getCommunityStats: () => requestJSON("/community/stats"),
  joinCommunity: (invitation_code: string) =>
    requestJSON("/community/join", { method: "POST", body: JSON.stringify({ invitation_code }) }),

  // Environmental Impact
  getEnvironmentalImpact: () => requestJSON("/environmental/impact"),

  // Dataset Uploads (CSV)
  uploadConsumptionCSV(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    return requestJSON("/datasets/upload-consumption", { method: "POST", body: formData });
  },
  uploadApplianceCSV(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    return requestJSON("/datasets/upload-appliances", { method: "POST", body: formData });
  },

  // Optimization Goals & ML/DSA Analytics
  saveOptimizationGoals: (payload: any) =>
    requestJSON("/optimization/goals", { method: "POST", body: JSON.stringify(payload) }),
  getOptimizationGoals: () => requestJSON("/optimization/goals"),
  generateOptimizationPlans: () =>
    requestJSON("/optimization/generate-plans", { method: "POST" }),
  getMLAnalysis: () => requestJSON("/optimization/ml-analysis"),
  getReportData: () => requestJSON("/reports/summary"),
};
