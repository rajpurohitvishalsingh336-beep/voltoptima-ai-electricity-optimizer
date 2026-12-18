"use client";

import { useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { useToast } from "@/components/toast-provider";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";

const CONSUMPTION_PRESET_DATASETS = [
  {
    id: "apspdcl_standard",
    title: "1. APSPDCL 12-Month Household (2026)",
    badge: "12 Months • 165–365 kWh",
    description:
      "Standard 2–3 BHK Vijayawada seasonal curve with Summer cooling peak (May 365 kWh) and Winter baseline (165 kWh).",
    filename: "ap_household_consumption.csv",
    url: "/sample_data/ap_household_consumption.csv",
  },
  {
    id: "apcpdcl_anomaly",
    title: "2. APCPDCL 18-Month High-Load & Anomaly",
    badge: "18 Months • 220–685 kWh",
    description:
      "High-load Guntur residence (Jul 2025–Dec 2026) with an Aug 2026 spike (685 kWh) to test Isolation Forest anomaly detection & ML holdout.",
    filename: "apcpdcl_high_load_anomaly_2025_2026.csv",
    url: "/sample_data/apcpdcl_high_load_anomaly_2025_2026.csv",
  },
  {
    id: "apepdcl_budget",
    title: "3. APEPDCL 12-Month Compact Budget Home",
    badge: "12 Months • 95–205 kWh",
    description:
      "Visakhapatnam compact home mostly within APERC Slabs 1–4 (₹1.90–₹6.00/kWh) for low-to-mid slab optimization.",
    filename: "apepdcl_budget_household_2026.csv",
    url: "/sample_data/apepdcl_budget_household_2026.csv",
  },
];

const APPLIANCE_PRESET_DATASETS = [
  {
    id: "ap_standard_apps",
    title: "1. Standard AP Household Appliances (5 Devices)",
    badge: "~355 kWh/mo",
    description: "1.5T Inverter AC, 260L Refrigerator, 3 BLDC Fans, 15L Geyser, LED Lights.",
    filename: "ap_household_appliances.csv",
    url: "/sample_data/ap_household_appliances.csv",
  },
  {
    id: "ap_villa_apps",
    title: "2. High-Load AP Villa Appliances (7 Devices)",
    badge: "Dual AC + EV",
    description: "Dual Inverter ACs, 320L Refrigerator, 25L Geyser, Induction Cooktop, EV Charger, Fans.",
    filename: "ap_high_load_villa_appliances.csv",
    url: "/sample_data/ap_high_load_villa_appliances.csv",
  },
];

export default function UploadPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"bill" | "consumption_csv" | "appliance_csv">("bill");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [extractedBill, setExtractedBill] = useState<any>(null);
  const [editFields, setEditFields] = useState<any>(null);
  const [confirmedSuccess, setConfirmedSuccess] = useState(false);

  const [consumptionReport, setConsumptionReport] = useState<any>(null);
  const [applianceReport, setApplianceReport] = useState<any>(null);

  const processBillFile = async (file: File) => {
    setLoading(true);
    setMessage(null);
    setExtractedBill(null);
    setConfirmedSuccess(false);

    try {
      const res = await api.uploadBill(file);
      const data = res.extracted_data || {};
      const now = new Date();
      setExtractedBill(res);
      setEditFields({
        discom_name: res.discom_identified || data.discom_name || "APSPDCL",
        consumer_service_number: data.consumer_service_number || "",
        masked_service_number: res.masked_service_number || data.masked_service_number || "",
        bill_month: data.bill_month ?? now.getMonth() + 1,
        bill_year: data.bill_year ?? now.getFullYear(),
        previous_reading: data.previous_reading ?? 0,
        current_reading: data.current_reading ?? data.units_consumed ?? 0,
        units_consumed: data.units_consumed ?? 0,
        total_amount: data.total_amount ?? 0,
        fixed_charges: data.fixed_charges ?? 0,
        energy_charges: data.energy_charges ?? 0,
        electricity_duty: data.electricity_duty ?? 0,
        fuel_surcharge_fac: data.fuel_surcharge_fac ?? 0,
        arrears: data.arrears ?? 0,
        adjustments: data.adjustments ?? 0,
        subsidies: data.subsidies ?? 0,
        due_date: data.due_date || "",
        billing_days: data.billing_days ?? 30,
        sanctioned_load_kw: data.sanctioned_load_kw ?? 2.0,
        storage_path: res.storage_path || null,
        file_name: res.file_name || file.name,
      });
      const note =
        res.ocr_status === "manual_review_required"
          ? "Image/scan uploaded. Please verify or fill in the bill readings below before saving."
          : "Electricity bill extracted! Review or adjust any field below before saving.";
      setMessage({ type: "success", text: note });
      toast.success("Bill processed for verification.");
    } catch (err: any) {
      const msg = err.message || "Failed to parse bill";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBillUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processBillFile(file);
  };

  const handleLoadSampleBillPdf = async () => {
    setLoading(true);
    try {
      const resp = await fetch("/sample_data/sample_ap_bill.pdf");
      if (!resp.ok) throw new Error("Could not fetch sample_ap_bill.pdf");
      const blob = await resp.blob();
      const file = new File([blob], "sample_ap_bill.pdf", { type: "application/pdf" });
      await processBillFile(file);
    } catch (err: any) {
      const msg = err?.message || "Failed to load sample PDF bill";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
      setLoading(false);
    }
  };

  const handleConfirmBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFields) return;
    setLoading(true);
    setMessage(null);
    try {
      await api.confirmBill({
        ...editFields,
        bill_month: Number(editFields.bill_month),
        bill_year: Number(editFields.bill_year),
        previous_reading: Number(editFields.previous_reading),
        current_reading: Number(editFields.current_reading),
        units_consumed: Number(editFields.units_consumed),
        total_amount: Number(editFields.total_amount),
        fixed_charges: Number(editFields.fixed_charges || 0),
        energy_charges: Number(editFields.energy_charges || 0),
        electricity_duty: Number(editFields.electricity_duty || 0),
        fuel_surcharge_fac: Number(editFields.fuel_surcharge_fac || 0),
        arrears: Number(editFields.arrears || 0),
        adjustments: Number(editFields.adjustments || 0),
        subsidies: Number(editFields.subsidies || 0),
        billing_days: Number(editFields.billing_days || 30),
        sanctioned_load_kw: Number(editFields.sanctioned_load_kw || 2.0),
        due_date: editFields.due_date || null,
      });
      setConfirmedSuccess(true);
      const okMsg = "Bill verified and saved! Proceed to Select Appliances or Bill Intelligence.";
      setMessage({ type: "success", text: okMsg });
      toast.success("Verified electricity bill saved.");
    } catch (err: any) {
      const msg = err.message || "Failed to confirm bill";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const processConsumptionFile = async (file: File) => {
    setLoading(true);
    setMessage(null);
    setConsumptionReport(null);

    try {
      const res = await api.uploadConsumptionCSV(file);
      setConsumptionReport(res);
      const msg = `CSV processed! ${res.valid_records_count} records validated, ${res.duplicates_removed} duplicates removed.`;
      setMessage({ type: "success", text: msg });
      toast.success(msg);
    } catch (err: any) {
      const msg = err.message || "Failed to process CSV";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleConsumptionCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processConsumptionFile(file);
  };

  const handleLoadConsumptionPreset = async (preset: (typeof CONSUMPTION_PRESET_DATASETS)[number]) => {
    setLoading(true);
    try {
      const resp = await fetch(preset.url);
      if (!resp.ok) throw new Error(`Could not load ${preset.filename}`);
      const blob = await resp.blob();
      const file = new File([blob], preset.filename, { type: "text/csv" });
      await processConsumptionFile(file);
    } catch (err: any) {
      const msg = err?.message || "Failed to load preset dataset";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
      setLoading(false);
    }
  };

  const processApplianceFile = async (file: File) => {
    setLoading(true);
    setMessage(null);
    setApplianceReport(null);

    try {
      const res = await api.uploadApplianceCSV(file);
      setApplianceReport(res);
      const msg = `Appliance CSV imported! ${res.total_appliances} appliances loaded (${res.total_estimated_load_kwh} kWh total).`;
      setMessage({ type: "success", text: msg });
      toast.success(msg);
    } catch (err: any) {
      const msg = err.message || "Failed to process appliance CSV";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleApplianceCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processApplianceFile(file);
  };

  const handleLoadAppliancePreset = async (preset: (typeof APPLIANCE_PRESET_DATASETS)[number]) => {
    setLoading(true);
    try {
      const resp = await fetch(preset.url);
      if (!resp.ok) throw new Error(`Could not load ${preset.filename}`);
      const blob = await resp.blob();
      const file = new File([blob], preset.filename, { type: "text/csv" });
      await processApplianceFile(file);
    } catch (err: any) {
      const msg = err?.message || "Failed to load appliance preset dataset";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Navbar
        title="Upload Electricity Bills & Datasets"
        subtitle="Ingest PDF/Image Electricity Bills with OCR + APERC Verification, or Historical CSV Datasets"
      />

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("bill")}
          className={`py-3 px-5 text-sm font-semibold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "bill"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Electricity Bill (PDF / Image)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("consumption_csv")}
          className={`py-3 px-5 text-sm font-semibold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "consumption_csv"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Historical Consumption (CSV)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("appliance_csv")}
          className={`py-3 px-5 text-sm font-semibold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "appliance_csv"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Appliance Dataset (CSV)</span>
        </button>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl flex items-center gap-3 text-sm ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* TAB 1: Electricity Bill */}
      {activeTab === "bill" && (
        <div className="space-y-6">
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:border-emerald-500 transition-colors">
            <UploadCloud className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 mb-1">
              Upload Your Andhra Pradesh Electricity Bill
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Supported formats: PDF, PNG, JPG, JPEG up to 10 MB (APSPDCL, APCPDCL, APEPDCL)
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer shadow-sm transition-all">
                <span>{loading ? "Processing Bill..." : "Browse Bill File"}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleBillUpload}
                  className="hidden"
                  disabled={loading}
                />
              </label>
              <button
                type="button"
                disabled={loading}
                onClick={handleLoadSampleBillPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Test Sample AP Bill PDF</span>
              </button>
              <a
                href="/sample_data/sample_ap_bill.pdf"
                download="sample_ap_bill.pdf"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Sample PDF</span>
              </a>
            </div>
          </div>

          {extractedBill && editFields && (
            <form
              onSubmit={handleConfirmBill}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-2">
                <div>
                  <h4 className="font-bold text-slate-900">Review &amp; Correct Extracted Bill Values</h4>
                  <p className="text-xs text-slate-500">
                    Method: <span className="font-mono">{extractedBill.ocr_method}</span> • Service No:{" "}
                    <strong>{extractedBill.masked_service_number || "N/A"}</strong> • Confidence:{" "}
                    <strong>{extractedBill.extracted_data?.confidence_score ?? 0}%</strong>
                  </p>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded bg-emerald-100 text-emerald-700 self-start">
                  {editFields.discom_name}
                </span>
              </div>

              {extractedBill.validation?.warnings?.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Validation Warnings</span>
                  </p>
                  {extractedBill.validation.warnings.map((w: string, i: number) => (
                    <p key={i} className="pl-5">• {w}</p>
                  ))}
                </div>
              )}

              {extractedBill.ai_explanation && (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 leading-relaxed">
                  <strong className="text-emerald-800 block mb-0.5">AI Bill Intelligence Summary:</strong>
                  {extractedBill.ai_explanation}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">DISCOM</label>
                  <select
                    value={editFields.discom_name}
                    onChange={(e) => setEditFields({ ...editFields, discom_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="APSPDCL">APSPDCL</option>
                    <option value="APCPDCL">APCPDCL</option>
                    <option value="APEPDCL">APEPDCL</option>
                    <option value="MSEDCL">MSEDCL</option>
                    <option value="BESCOM">BESCOM</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Billing Month</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={editFields.bill_month}
                    onChange={(e) => setEditFields({ ...editFields, bill_month: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Billing Year</label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    required
                    value={editFields.bill_year}
                    onChange={(e) => setEditFields({ ...editFields, bill_year: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Billing Days</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={editFields.billing_days}
                    onChange={(e) => setEditFields({ ...editFields, billing_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Previous Reading</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editFields.previous_reading}
                    onChange={(e) => setEditFields({ ...editFields, previous_reading: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Current Reading</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editFields.current_reading}
                    onChange={(e) => setEditFields({ ...editFields, current_reading: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Units Consumed (kWh)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editFields.units_consumed}
                    onChange={(e) => setEditFields({ ...editFields, units_consumed: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Total Payable (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={editFields.total_amount}
                    onChange={(e) => setEditFields({ ...editFields, total_amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={loading || confirmedSuccess}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50"
                >
                  {confirmedSuccess ? "Verified & Saved ✓" : "Confirm & Save Bill"}
                </button>
                {confirmedSuccess && (
                  <Link
                    href="/appliances"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all"
                  >
                    <span>Proceed to Select Appliances</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: Historical Consumption CSV */}
      {activeTab === "consumption_csv" && (
        <div className="space-y-6">
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:border-emerald-500 transition-colors">
            <FileSpreadsheet className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 mb-1">
              Upload Historical Monthly Consumption Dataset
            </h3>
            <p className="text-xs text-slate-500 mb-2">
              Required CSV columns:{" "}
              <code className="bg-slate-100 px-1 py-0.5 rounded text-emerald-700">
                bill_year, bill_month, units_consumed
              </code>
            </p>
            <p className="text-[11px] text-slate-400 mb-4">
              Optional:{" "}
              <code className="bg-slate-100 px-1 py-0.5 rounded">
                total_amount, previous_reading, current_reading, discom_name
              </code>
            </p>

            <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer shadow-sm transition-all">
              <span>{loading ? "Validating Dataset..." : "Upload Consumption CSV"}</span>
              <input
                type="file"
                accept=".csv"
                onChange={handleConsumptionCSV}
                className="hidden"
                disabled={loading}
              />
            </label>
          </div>

          {/* Built-in Ready-to-Use Consumption Datasets */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>Built-In Project Consumption Datasets (APERC FY 2026-27)</span>
                </h4>
                <p className="text-xs text-slate-500">
                  Import any of these 3 pre-built AP household datasets directly into your account or download the CSV file.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CONSUMPTION_PRESET_DATASETS.map((ds) => (
                <div
                  key={ds.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {ds.badge}
                    </span>
                    <h5 className="font-bold text-xs text-slate-900">{ds.title}</h5>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{ds.description}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleLoadConsumptionPreset(ds)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition-colors disabled:opacity-50"
                    >
                      Load into Account
                    </button>
                    <a
                      href={ds.url}
                      download={ds.filename}
                      className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-[11px]"
                    >
                      <Download className="w-3 h-3" />
                      <span>CSV</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {consumptionReport && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="font-bold text-slate-800">Dataset Validation &amp; Quality Report</h4>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                  Completeness: {consumptionReport.data_quality_report?.completeness_score}%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-400 block mb-0.5">Valid Records</span>
                  <span className="font-bold text-slate-800 text-sm">
                    {consumptionReport.valid_records_count}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-400 block mb-0.5">Duplicates Removed</span>
                  <span className="font-bold text-slate-800 text-sm">
                    {consumptionReport.duplicates_removed}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-400 block mb-0.5">Quarantined Invalid</span>
                  <span className="font-bold text-slate-800 text-sm">
                    {consumptionReport.quarantined_records_count}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-400 block mb-0.5">Persisted Rows</span>
                  <span className="font-bold text-emerald-600 text-sm">
                    {consumptionReport.persisted_count ?? consumptionReport.valid_records_count}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="p-3">Year</th>
                      <th className="p-3">Month</th>
                      <th className="p-3">Units (kWh)</th>
                      <th className="p-3">Amount (₹)</th>
                      <th className="p-3">DISCOM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(consumptionReport.preview_records || []).map((rec: any, idx: number) => (
                      <tr key={idx}>
                        <td className="p-3">{rec.bill_year}</td>
                        <td className="p-3">{rec.bill_month}</td>
                        <td className="p-3 font-semibold">{rec.units_consumed}</td>
                        <td className="p-3">₹{rec.total_amount}</td>
                        <td className="p-3">{rec.discom_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Appliance Dataset CSV */}
      {activeTab === "appliance_csv" && (
        <div className="space-y-6">
          <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:border-emerald-500 transition-colors">
            <Database className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 mb-1">Upload Appliance Inventory CSV</h3>
            <p className="text-xs text-slate-500 mb-2">
              Required columns:{" "}
              <code className="bg-slate-100 px-1 py-0.5 rounded text-emerald-700">
                name, rated_wattage, daily_usage_hours
              </code>
            </p>
            <p className="text-[11px] text-slate-400 mb-4">
              Optional: category, quantity, days_used_per_month, duty_cycle, is_inverter
            </p>

            <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer shadow-sm transition-all">
              <span>{loading ? "Importing Appliances..." : "Upload Appliance CSV"}</span>
              <input
                type="file"
                accept=".csv"
                onChange={handleApplianceCSV}
                className="hidden"
                disabled={loading}
              />
            </label>
          </div>

          {/* Built-in Ready-to-Use Appliance Datasets */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div>
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Built-In Project Appliance Datasets</span>
              </h4>
              <p className="text-xs text-slate-500">
                Quick-import a complete Andhra Pradesh household appliance profile or download the CSV template.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {APPLIANCE_PRESET_DATASETS.map((ds) => (
                <div
                  key={ds.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {ds.badge}
                    </span>
                    <h5 className="font-bold text-xs text-slate-900">{ds.title}</h5>
                    <p className="text-[11px] text-slate-600">{ds.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleLoadAppliancePreset(ds)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition-colors disabled:opacity-50"
                    >
                      Import Appliances
                    </button>
                    <a
                      href={ds.url}
                      download={ds.filename}
                      className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-[11px]"
                    >
                      <Download className="w-3 h-3" />
                      <span>CSV</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {applianceReport && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="font-bold text-slate-800">Imported Appliance Inventory</h4>
                <span className="text-xs font-bold px-2.5 py-1 rounded bg-emerald-100 text-emerald-700">
                  Total: {applianceReport.total_estimated_load_kwh} kWh/month
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="p-3">Appliance</th>
                      <th className="p-3">Power (W)</th>
                      <th className="p-3">Hours/Day</th>
                      <th className="p-3">Est. Monthly kWh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(applianceReport.preview_records || []).map((a: any, idx: number) => (
                      <tr key={idx}>
                        <td className="p-3 font-semibold">{a.name}</td>
                        <td className="p-3">{a.rated_wattage}W</td>
                        <td className="p-3">{a.daily_usage_hours}h</td>
                        <td className="p-3 font-bold text-emerald-700">{a.estimated_monthly_kwh} kWh</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
