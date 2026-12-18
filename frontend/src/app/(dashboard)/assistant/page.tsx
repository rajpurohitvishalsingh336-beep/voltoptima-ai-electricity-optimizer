"use client";

import React, { useEffect, useRef, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { useToast } from "@/components/toast-provider";
import { Bot, Send, ShieldCheck, Sparkles, Trash2, User } from "lucide-react";

const SUGGESTED_QUESTIONS = [
  "Why did my electricity bill increase?",
  "Which appliance consumes the most electricity?",
  "How can I reduce my monthly bill?",
  "How much electricity does my AC consume?",
  "What will my next month's bill be?",
  "How much can I save by reducing appliance usage?",
  "Explain my electricity bill.",
  "Compare my last three electricity bills.",
];

const INITIAL_GREETING = {
  role: "assistant",
  content:
    "Hello! I am your VoltOptima AI Energy Assistant for Andhra Pradesh (APSPDCL / APCPDCL / APEPDCL). I answer questions grounded strictly in your verified electricity bills, registered appliances, ML forecast, and official APERC FY 2026-27 telescopic tariff slabs.",
  ai_engine: "APERC Grounded Energy Assistant",
};

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Markdown table block
    if (line.startsWith("|") && lines[i + 1]?.trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      const parseCells = (row: string) =>
        row
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseCells(tableLines[0]);
      const rows = tableLines
        .slice(1)
        .filter((r) => !/^[:\-\s|]+$/.test(r))
        .map(parseCells);

      blocks.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-2 rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="px-2.5 py-1.5">
                    {renderInlineBold(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 text-slate-700">
                      {renderInlineBold(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (line.startsWith("### ") || line.startsWith("#### ")) {
      const clean = line.replace(/^#{3,4}\s+/, "");
      blocks.push(
        <h4 key={`h-${i}`} className="font-bold text-sm text-slate-900 pt-1">
          {renderInlineBold(clean)}
        </h4>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const listItems: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))) {
        listItems.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-4 space-y-1">
          {listItems.map((item, li) => (
            <li key={li}>{renderInlineBold(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    blocks.push(<p key={`p-${i}`}>{renderInlineBold(line)}</p>);
    i += 1;
  }

  return <div className="space-y-1.5">{blocks}</div>;
}

export default function AssistantPage() {
  const toast = useToast();
  const [messages, setMessages] = useState<any[]>([INITIAL_GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadHistory() {
      try {
        const history = await api.getChatHistory();
        if (Array.isArray(history) && history.length > 0) {
          setMessages([INITIAL_GREETING, ...history]);
        }
      } catch {
      } finally {
        setLoadingHistory(false);
      }
    }
    loadHistory();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSend = async (textToSend?: string) => {
    const q = (textToSend || input).trim();
    if (!q || loading) return;

    const userMsg = { role: "user", content: q };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setLoading(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await api.sendChatMessage(q, historyPayload);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.content,
          evidence_data: res.evidence_data,
          ai_engine: res.ai_engine,
        },
      ]);
    } catch (err: any) {
      const msg = err?.message || "Failed to communicate with Energy Assistant.";
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${msg}`,
          ai_engine: "System Error",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    try {
      await api.clearChatHistory();
      setMessages([INITIAL_GREETING]);
      toast.info("Chat history cleared.");
    } catch (err: any) {
      toast.error(err?.message || "Could not clear chat history.");
    }
  };

  return (
    <div className="space-y-4 flex flex-col h-[calc(100vh-5.5rem)]">
      <Navbar
        title="AI Energy Assistant"
        subtitle="OpenAI Responses API + APERC Deterministic Grounding on Your Household Data"
      />

      <div className="flex-1 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col overflow-hidden min-h-0">
        <div className="px-4 sm:px-6 py-3 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Grounded on Verified Bills, Appliances &amp; APERC FY 2026-27 Slabs</span>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>

        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4">
          {loadingHistory ? (
            <div className="text-center text-xs text-slate-400 py-8">Loading conversation history...</div>
          ) : (
            messages.map((msg, i) => (
              <div
                key={i}
                className={`flex gap-3 max-w-2xl ${msg.role === "user" ? "ml-auto flex-row-reverse" : ""}`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                    msg.role === "user"
                      ? "bg-slate-900 text-white"
                      : "bg-emerald-600 text-white shadow-sm shadow-emerald-600/30"
                  }`}
                >
                  {msg.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>

                <div
                  className={`p-4 rounded-2xl text-xs leading-relaxed space-y-2 ${
                    msg.role === "user"
                      ? "bg-emerald-600 text-white font-medium rounded-tr-xs"
                      : "bg-slate-100 text-slate-800 rounded-tl-xs"
                  }`}
                >
                  {msg.role === "user" ? (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  ) : (
                    <FormattedMarkdown text={String(msg.content || "")} />
                  )}

                  {msg.evidence_data && (
                    <div className="pt-2 border-t border-slate-200/80 text-[10px] text-slate-500 space-y-0.5">
                      <p className="font-bold text-slate-700">Verified Evidence Used ({msg.evidence_data.discom}):</p>
                      <p>
                        Latest Bill: {msg.evidence_data.latest_bill_units ?? "N/A"} kWh (₹
                        {msg.evidence_data.latest_bill_amount ?? "N/A"})
                      </p>
                      {msg.evidence_data.top_appliance && (
                        <p>
                          Top Appliance: {msg.evidence_data.top_appliance} (~
                          {msg.evidence_data.top_appliance_kwh} kWh/mo)
                        </p>
                      )}
                    </div>
                  )}

                  {msg.ai_engine && (
                    <div className="text-[10px] font-semibold text-emerald-700 pt-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>{msg.ai_engine}</span>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex gap-3 max-w-xl">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="p-4 rounded-2xl bg-slate-100 text-slate-600 rounded-tl-xs text-xs flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span>Analyzing your verified energy data...</span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center gap-2 overflow-x-auto">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
            Quick Prompts:
          </span>
          {SUGGESTED_QUESTIONS.map((q, idx) => (
            <button
              type="button"
              key={idx}
              onClick={() => handleSend(q)}
              disabled={loading}
              className="whitespace-nowrap px-3 py-1 rounded-full bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 text-xs font-medium border border-slate-200 hover:border-emerald-300 transition-all shrink-0"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="p-4 bg-white border-t border-slate-200">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask why your bill increased, about your AC load, or compare your last 3 bills..."
              disabled={loading}
              className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all"
            >
              <span>Ask</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
