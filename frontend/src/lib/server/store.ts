import crypto from "crypto";
import { getStore } from "@netlify/blobs";

export const DEMO_USER_ID = "00000000-0000-0000-0000-000000000001";
export const DEMO_USER_EMAIL = "demo.consumer@electricity-ai.org";

export interface LocalUserRecord {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  password_salt: string;
  password_hash: string;
  household_type: string;
  state: string;
  city: string;
  electricity_provider: string;
  sanctioned_load_kw: number;
  num_members: number;
  monthly_budget: number;
  consumer_number: string | null;
  created_at: number;
}

export interface AuthUser {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  token: string;
  is_demo: boolean;
  auth_provider: "local" | "supabase" | "demo";
}

export interface UserWorkspace {
  household: Record<string, any>;
  bills: Record<string, any>[];
  appliances: Record<string, any>[];
  anomalies: Record<string, any>[];
  goals: Record<string, any>;
  chat_history: Record<string, any>[];
  communities: string[];
}

const TOKEN_PREFIX = "vlocal.";
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;
const PBKDF2_ITERATIONS = 100_000;
const USER_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/;

const globalForStore = globalThis as typeof globalThis & {
  __voltMemKV?: Map<string, any>;
  __voltBlobsDisabledUntil?: number;
};
const memKV = (globalForStore.__voltMemKV ??= new Map<string, any>());

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function sanitizeBlobKey(key: string): string {
  return key.replace(/:/g, "_");
}

function getBlobStore() {
  if (globalForStore.__voltBlobsDisabledUntil && Date.now() < globalForStore.__voltBlobsDisabledUntil) {
    return null;
  }
  try {
    return getStore("voltoptima-state-v1");
  } catch {
    return null;
  }
}

export async function probeBlobsStatus(): Promise<{
  has_context: boolean;
  ok: boolean;
  latency_ms: number;
  error?: string;
}> {
  const t0 = Date.now();
  const hasContext = Boolean(
    (globalThis as any).netlifyBlobsContext || process.env.NETLIFY_BLOBS_CONTEXT
  );
  try {
    const store = getStore("voltoptima-state-v1");
    await withTimeout(store.get("health_probe", { type: "text" }), 2000);
    return { has_context: hasContext, ok: true, latency_ms: Date.now() - t0 };
  } catch (err: any) {
    return {
      has_context: hasContext,
      ok: false,
      latency_ms: Date.now() - t0,
      error: err?.message || "Blobs probe failed",
    };
  }
}

async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const cleanKey = sanitizeBlobKey(key);
  const store = getBlobStore();
  if (store) {
    try {
      const val = await withTimeout(store.get(cleanKey, { type: "json" }), 1800);
      if (val !== null && val !== undefined) {
        memKV.set(cleanKey, val);
        return val as T;
      }
    } catch {
      // Back off Blobs for 60s on timeout/network failure so subsequent API calls return in <5ms
      globalForStore.__voltBlobsDisabledUntil = Date.now() + 60_000;
    }
  }
  return memKV.has(cleanKey) ? (memKV.get(cleanKey) as T) : fallback;
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const cleanKey = sanitizeBlobKey(key);
  memKV.set(cleanKey, value);
  const store = getBlobStore();
  if (store) {
    try {
      await withTimeout(store.setJSON(cleanKey, value), 1800);
    } catch {
      globalForStore.__voltBlobsDisabledUntil = Date.now() + 60_000;
    }
  }
}

async function getSigningSecret(): Promise<string> {
  const envSecret = process.env.LOCAL_AUTH_SECRET?.trim();
  if (envSecret) return envSecret;

  let cached = await kvGet<string | null>("system:auth-secret", null);
  if (!cached) {
    cached = crypto.randomBytes(48).toString("base64url");
    await kvSet("system:auth-secret", cached);
  }
  return cached;
}

export function defaultSeedBills(userId: string, provider = "APSPDCL"): Record<string, any>[] {
  return [
    {
      id: userId === DEMO_USER_ID ? "b1111111-1111-1111-1111-111111111111" : crypto.randomUUID(),
      user_id: userId,
      bill_month: 8,
      bill_year: 2026,
      previous_reading: 2100.0,
      current_reading: 2290.0,
      units_consumed: 190.0,
      fixed_charges: 55.0,
      energy_charges: 945.0,
      electricity_duty_tax: 11.4,
      fuel_adjustment_charges: 47.5,
      other_charges: 0.0,
      subsidies_adjustments: 0.0,
      total_amount: 1058.9,
      due_date: "2026-09-15",
      billing_days: 30,
      is_verified: true,
      discom_name: provider,
      consumer_service_number: "10239847582",
      masked_service_number: "1023****582",
    },
    {
      id: userId === DEMO_USER_ID ? "b2222222-2222-2222-2222-222222222222" : crypto.randomUUID(),
      user_id: userId,
      bill_month: 9,
      bill_year: 2026,
      previous_reading: 2290.0,
      current_reading: 2505.0,
      units_consumed: 215.0,
      fixed_charges: 65.0,
      energy_charges: 1095.0,
      electricity_duty_tax: 12.9,
      fuel_adjustment_charges: 53.75,
      other_charges: 0.0,
      subsidies_adjustments: 0.0,
      total_amount: 1226.65,
      due_date: "2026-10-15",
      billing_days: 30,
      is_verified: true,
      discom_name: provider,
      consumer_service_number: "10239847582",
      masked_service_number: "1023****582",
    },
    {
      id: userId === DEMO_USER_ID ? "b3333333-3333-3333-3333-333333333333" : crypto.randomUUID(),
      user_id: userId,
      bill_month: 10,
      bill_year: 2026,
      previous_reading: 2505.0,
      current_reading: 2745.0,
      units_consumed: 240.0,
      fixed_charges: 65.0,
      energy_charges: 1313.75,
      electricity_duty_tax: 14.4,
      fuel_adjustment_charges: 60.0,
      other_charges: 0.0,
      subsidies_adjustments: 0.0,
      total_amount: 1453.15,
      due_date: "2026-11-15",
      billing_days: 30,
      is_verified: true,
      discom_name: provider,
      consumer_service_number: "10239847582",
      masked_service_number: "1023****582",
    },
    {
      id: userId === DEMO_USER_ID ? "b4444444-4444-4444-4444-444444444444" : crypto.randomUUID(),
      user_id: userId,
      bill_month: 11,
      bill_year: 2026,
      previous_reading: 2745.0,
      current_reading: 3045.0,
      units_consumed: 300.0,
      fixed_charges: 75.0,
      energy_charges: 1838.75,
      electricity_duty_tax: 18.0,
      fuel_adjustment_charges: 75.0,
      other_charges: 0.0,
      subsidies_adjustments: 0.0,
      total_amount: 2006.75,
      due_date: "2026-12-15",
      billing_days: 30,
      is_verified: true,
      discom_name: provider,
      consumer_service_number: "10239847582",
      masked_service_number: "1023****582",
    },
  ];
}

export function defaultSeedAppliances(userId: string): Record<string, any>[] {
  return [
    {
      id: userId === DEMO_USER_ID ? "a1111111-1111-1111-1111-111111111111" : crypto.randomUUID(),
      user_id: userId,
      name: "1.5 Ton 5-Star Inverter AC",
      category: "air_conditioner",
      brand_model: "LG DUALCOOL Inverter",
      quantity: 1,
      rated_wattage: 1450.0,
      daily_usage_hours: 6.0,
      days_used_per_month: 30,
      duty_cycle: 0.6,
      efficiency_rating: "5 Star BEE",
      is_inverter: true,
      estimated_daily_kwh: 5.22,
      estimated_monthly_kwh: 156.6,
      estimated_monthly_cost: 939.6,
    },
    {
      id: userId === DEMO_USER_ID ? "a2222222-2222-2222-2222-222222222222" : crypto.randomUUID(),
      user_id: userId,
      name: "260L Double Door Refrigerator",
      category: "refrigerator",
      brand_model: "Samsung Digital Inverter",
      quantity: 1,
      rated_wattage: 210.0,
      daily_usage_hours: 24.0,
      days_used_per_month: 30,
      duty_cycle: 0.4,
      efficiency_rating: "4 Star",
      is_inverter: true,
      estimated_daily_kwh: 2.016,
      estimated_monthly_kwh: 60.48,
      estimated_monthly_cost: 362.88,
    },
    {
      id: userId === DEMO_USER_ID ? "a3333333-3333-3333-3333-333333333333" : crypto.randomUUID(),
      user_id: userId,
      name: "3x 28W BLDC Ceiling Fans",
      category: "ceiling_fan",
      brand_model: "Atomberg Renesa BLDC",
      quantity: 3,
      rated_wattage: 28.0,
      daily_usage_hours: 14.0,
      days_used_per_month: 30,
      duty_cycle: 1.0,
      efficiency_rating: "5 Star",
      is_inverter: false,
      estimated_daily_kwh: 1.176,
      estimated_monthly_kwh: 35.28,
      estimated_monthly_cost: 211.68,
    },
    {
      id: userId === DEMO_USER_ID ? "a4444444-4444-4444-4444-444444444444" : crypto.randomUUID(),
      user_id: userId,
      name: "15L Storage Water Geyser",
      category: "water_heater",
      brand_model: "Havells Monza",
      quantity: 1,
      rated_wattage: 2000.0,
      daily_usage_hours: 1.0,
      days_used_per_month: 30,
      duty_cycle: 1.0,
      efficiency_rating: "4 Star",
      is_inverter: false,
      estimated_daily_kwh: 2.0,
      estimated_monthly_kwh: 60.0,
      estimated_monthly_cost: 360.0,
    },
  ];
}

function defaultHousehold(userId: string): Record<string, any> {
  return {
    user_id: userId,
    household_name: "Primary AP Household",
    household_type: "apartment",
    num_members: 4,
    state: "Andhra Pradesh",
    city: "Vijayawada",
    electricity_provider: "APSPDCL",
    sanctioned_load_kw: 2.0,
    monthly_budget: 2500.0,
    currency: "INR",
    grid_emission_factor: 0.82,
  };
}

function defaultGoals(userId: string): Record<string, any> {
  return {
    user_id: userId,
    goals: ["reduce_bill", "reduce_kwh", "identify_high_consumers"],
    target_reduction_percent: 15.0,
    desired_monthly_budget: 2500.0,
    protected_appliances: ["Refrigerator", "Medical Equipment"],
    preference_priority: "minimum_cost",
    comfort_priority_level: "balanced",
  };
}

export async function getWorkspace(userId: string): Promise<UserWorkspace> {
  const existing = await kvGet<UserWorkspace | null>(`workspace:${userId}`, null);
  if (existing) return existing;

  const isDemo = userId === DEMO_USER_ID;
  const fresh: UserWorkspace = {
    household: defaultHousehold(userId),
    bills: isDemo ? defaultSeedBills(userId) : [],
    appliances: isDemo ? defaultSeedAppliances(userId) : [],
    anomalies: [],
    goals: defaultGoals(userId),
    chat_history: [],
    communities: [],
  };
  await kvSet(`workspace:${userId}`, fresh);
  return fresh;
}

export async function saveWorkspace(userId: string, ws: UserWorkspace): Promise<void> {
  await kvSet(`workspace:${userId}`, ws);
}

export function validateUserIdFormat(uid: string): { ok: boolean; reason: string } {
  const clean = (uid || "").trim();
  if (!clean) return { ok: false, reason: "User ID is required." };
  if (["demo", "demo-token", "admin", "root", "system"].includes(clean.toLowerCase())) {
    return { ok: false, reason: "That reserved User ID cannot be used." };
  }
  if (!USER_ID_REGEX.test(clean)) {
    return {
      ok: false,
      reason:
        "User ID must be 3–32 characters, start with a letter/number, and contain only letters, digits, '.', '_' or '-'.",
    };
  }
  return { ok: true, reason: "User ID format is valid." };
}

export async function getAllUsers(): Promise<Record<string, LocalUserRecord>> {
  return kvGet<Record<string, LocalUserRecord>>("users:registry", {});
}

export async function suggestUniqueUserId(prefix = "VOLT-AP"): Promise<string> {
  const users = await getAllUsers();
  const taken = new Set(Object.values(users).map((u) => u.user_id.toLowerCase()));
  for (let i = 0; i < 30; i++) {
    const candidate = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${prefix}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

export async function checkUserIdAvailability(userId: string): Promise<{ available: boolean; reason: string }> {
  const fmt = validateUserIdFormat(userId);
  if (!fmt.ok) return { available: false, reason: fmt.reason };
  const users = await getAllUsers();
  const exists = Object.values(users).some(
    (u) => u.user_id.toLowerCase() === userId.trim().toLowerCase()
  );
  return exists
    ? { available: false, reason: "This User ID is already registered." }
    : { available: true, reason: "User ID is available." };
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const digest = crypto
    .pbkdf2Sync(password, Buffer.from(salt, "hex"), PBKDF2_ITERATIONS, 32, "sha256")
    .toString("hex");
  return { salt, hash: digest };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const { hash } = hashPassword(password, salt);
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(expectedHash, "hex"));
  } catch {
    return false;
  }
}

export async function createLocalUser(params: {
  user_id?: string | null;
  full_name: string;
  email?: string | null;
  password: string;
  household_type?: string;
  state?: string;
  city?: string;
  electricity_provider?: string;
  sanctioned_load_kw?: number;
  num_members?: number;
  monthly_budget?: number;
  consumer_number?: string | null;
  starter_template?: string;
}) {
  const fullName = (params.full_name || "").trim();
  if (fullName.length < 2) throw new Error("Full name must be at least 2 characters.");
  if (!params.password || params.password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  const users = await getAllUsers();
  let finalUid = (params.user_id || "").trim();
  if (!finalUid) {
    finalUid = await suggestUniqueUserId("VOLT-AP");
  } else {
    const fmt = validateUserIdFormat(finalUid);
    if (!fmt.ok) throw new Error(fmt.reason);
    const conflict = Object.values(users).some(
      (u) => u.user_id.toLowerCase() === finalUid.toLowerCase()
    );
    if (conflict) throw new Error(`User ID '${finalUid}' already exists.`);
  }

  const cleanEmail = (params.email || "").trim().toLowerCase();
  if (cleanEmail) {
    if (!cleanEmail.includes("@") || !cleanEmail.split("@")[1]?.includes(".")) {
      throw new Error("Please enter a valid email address.");
    }
    const emailTaken = Object.values(users).some((u) => u.email.toLowerCase() === cleanEmail);
    if (emailTaken) throw new Error(`Email '${cleanEmail}' is already registered.`);
  }

  const id = crypto.randomUUID();
  const { salt, hash } = hashPassword(params.password);
  const record: LocalUserRecord = {
    id,
    user_id: finalUid,
    email: cleanEmail,
    full_name: fullName,
    password_salt: salt,
    password_hash: hash,
    household_type: params.household_type || "apartment",
    state: params.state || "Andhra Pradesh",
    city: params.city || "Vijayawada",
    electricity_provider: params.electricity_provider || "APSPDCL",
    sanctioned_load_kw: Number(params.sanctioned_load_kw || 2.0),
    num_members: Number(params.num_members || 4),
    monthly_budget: Number(params.monthly_budget ?? 2500),
    consumer_number: params.consumer_number?.trim() || null,
    created_at: Math.floor(Date.now() / 1000),
  };

  users[id] = record;
  await kvSet("users:registry", users);

  const tpl = params.starter_template || "blank";
  const ws: UserWorkspace = {
    household: {
      user_id: id,
      household_name: `${fullName}'s Household`,
      household_type: record.household_type,
      num_members: record.num_members,
      state: record.state,
      city: record.city,
      electricity_provider: record.electricity_provider,
      consumer_number: record.consumer_number,
      sanctioned_load_kw: record.sanctioned_load_kw,
      monthly_budget: record.monthly_budget,
      currency: "INR",
      grid_emission_factor: 0.82,
    },
    bills: tpl === "ap_sample" ? defaultSeedBills(id, record.electricity_provider) : [],
    appliances:
      tpl === "appliances_only" || tpl === "ap_sample" ? defaultSeedAppliances(id) : [],
    anomalies: [],
    goals: defaultGoals(id),
    chat_history: [],
    communities: [],
  };
  await saveWorkspace(id, ws);

  return {
    id: record.id,
    user_id: record.user_id,
    email: record.email,
    full_name: record.full_name,
    household_type: record.household_type,
    state: record.state,
    city: record.city,
    electricity_provider: record.electricity_provider,
    sanctioned_load_kw: record.sanctioned_load_kw,
    num_members: record.num_members,
    monthly_budget: record.monthly_budget,
  };
}

export async function authenticateLocalUser(identifier: string, password: string) {
  const clean = (identifier || "").trim().toLowerCase();
  if (!clean || !password) return null;
  const users = await getAllUsers();
  const matched = Object.values(users).find(
    (u) => u.user_id.toLowerCase() === clean || (u.email && u.email.toLowerCase() === clean)
  );
  if (!matched) return null;
  if (!verifyPassword(password, matched.password_salt, matched.password_hash)) return null;

  const secret = await getSigningSecret();
  const now = Math.floor(Date.now() / 1000);
  const payloadB64 = Buffer.from(
    JSON.stringify({
      sub: matched.id,
      uid: matched.user_id,
      email: matched.email,
      name: matched.full_name,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");

  return {
    access_token: `${TOKEN_PREFIX}${payloadB64}.${sig}`,
    token_type: "bearer",
    user: {
      id: matched.id,
      user_id: matched.user_id,
      email: matched.email,
      full_name: matched.full_name,
      household_type: matched.household_type,
      state: matched.state,
      city: matched.city,
      electricity_provider: matched.electricity_provider,
      sanctioned_load_kw: matched.sanctioned_load_kw,
      num_members: matched.num_members,
      monthly_budget: matched.monthly_budget,
    },
  };
}

export async function resolveAuthUser(req: Request): Promise<AuthUser | null> {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (token.startsWith(TOKEN_PREFIX)) {
    const body = token.slice(TOKEN_PREFIX.length);
    const parts = body.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    try {
      const secret = await getSigningSecret();
      const expected = crypto.createHmac("sha256", secret).update(payloadB64).digest();
      const provided = Buffer.from(sigB64, "base64url");
      if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
        return null;
      }
      const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
      if (Number(claims.exp || 0) < Math.floor(Date.now() / 1000)) return null;
      const users = await getAllUsers();
      const rec = users[claims.sub];
      return {
        id: claims.sub,
        user_id: rec?.user_id || claims.uid || claims.sub,
        email: rec?.email || claims.email || "",
        full_name: rec?.full_name || claims.name || "Consumer",
        token,
        is_demo: false,
        auth_provider: "local",
      };
    } catch {
      return null;
    }
  }

  if (token && token !== "demo-token") {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supaKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supaUrl || !supaKey) return null;
    try {
      const res = await fetch(`${supaUrl}/auth/v1/user`, {
        headers: { Authorization: `Bearer ${token}`, apikey: supaKey },
      });
      if (!res.ok) return null;
      const user = await res.json();
      if (!user?.id) return null;
      const meta = user.user_metadata || {};
      return {
        id: user.id,
        user_id: meta.user_id || user.email || user.id,
        email: user.email || "",
        full_name: meta.full_name || (user.email ? user.email.split("@")[0] : "Consumer"),
        token,
        is_demo: false,
        auth_provider: "supabase",
      };
    } catch {
      return null;
    }
  }

  // Controlled AP Demo Sandbox
  return {
    id: DEMO_USER_ID,
    user_id: "DEMO-AP-001",
    email: DEMO_USER_EMAIL,
    full_name: "AP Demo Consumer",
    token: "demo-token",
    is_demo: true,
    auth_provider: "demo",
  };
}
