import crypto from "crypto";
import { NextResponse } from "next/server";
import { answerAssistantQuery, sortBillsAsc, trainAndForecast } from "@/lib/server/ml-dsa";
import { getWorkspace, resolveAuthUser, saveWorkspace } from "@/lib/server/store";
import { normalizeProviderName } from "@/lib/server/tariff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await resolveAuthUser(req);
  if (!user) {
    return NextResponse.json({ detail: "Authentication failed." }, { status: 401 });
  }
  const payload = await req.json();
  const query = String(payload?.query || "").trim();
  if (!query) {
    return NextResponse.json({ detail: "Query message cannot be empty." }, { status: 422 });
  }

  const ws = await getWorkspace(user.id);
  const bills = sortBillsAsc(ws.bills);
  const provider = normalizeProviderName(ws.household.electricity_provider || "APSPDCL");
  const forecast = trainAndForecast(
    bills,
    ws.appliances,
    provider,
    Number(ws.household.sanctioned_load_kw || 2),
    Number(ws.household.monthly_budget || 2500)
  );
  const reply = await answerAssistantQuery(query, {
    bills,
    appliances: ws.appliances,
    household: ws.household,
    forecast,
  });

  ws.chat_history.push({ id: crypto.randomUUID(), role: "user", content: query });
  ws.chat_history.push({ id: crypto.randomUUID(), ...reply });
  await saveWorkspace(user.id, ws);
  return NextResponse.json(reply);
}
