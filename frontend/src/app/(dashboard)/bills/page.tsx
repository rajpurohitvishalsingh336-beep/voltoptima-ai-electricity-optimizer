"use client";

import { useEffect, useRef, useState } from "react";
import { Navbar } from "@/components/navbar";
import { api } from "@/lib/api";
import { formatCurrency, formatKWh } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import {
  AlertTriangle,
  Edit2,
  Plus,
  ScanSearch,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";

export default function BillsPage() {
  const toast = useToast();
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [extractEdit, setExtractEdit] = useState<any>(null);

  const [showManualModal, setShowManualModal] = useState(false);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [manualForm, setManualForm] = useState({
    discom_name: "APSPDCL",
    consumer_service_number: "",
    bill_month: new Date().getMonth() + 1,
    bill_year: new Date().getFullYear(),
    previous_reading: 0,
    current_reading: 0,
    units_consumed: 0,
    total_amount: 0,
    fixed_charges: 75,
    energy_charges: 0,
    electricity_duty: 0,
    fuel_surcharge_fac: 0,
    billing_days: 30,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadBills();
  }, []);

  const loadBills = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.getBills();
      setBills(data || []);
    } catch (e: any) {
      const msg = e?.message || "Failed to load bills";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadResult(null);
    try {
      const result = await api.uploadBill(file);
      const ext = result.extracted_data || {};
      const now = new Date();
      setUploadResult(result);
      setExtractEdit({
        discom_name: result.discom_identified || ext.discom_name || "APSPDCL",
        consumer_service_number: ext.consumer_service_number || "",
        masked_service_number: result.masked_service_number || ext.masked_service_number || "",
        bill_month: ext.bill_month ?? now.getMonth() + 1,
        bill_year: ext.bill_year ?? now.getFullYear(),
        previous_reading: ext.previous_reading ?? 0,
        current_reading: ext.current_reading ?? ext.units_consumed ?? 0,
        units_consumed: ext.units_consumed ?? 0,
        total_amount: ext.total_amount ?? 0,
        fixed_charges: ext.fixed_charges ?? 0,
        energy_charges: ext.energy_charges ?? 0,
        electricity_duty: ext.electricity_duty ?? 0,
        fuel_surcharge_fac: ext.fuel_surcharge_fac ?? 0,
        arrears: ext.arrears ?? 0,
        subsidies: ext.subsidies ?? 0,
        billing_days: ext.billing_days ?? 30,
        storage_path: result.storage_path || null,
        file_name: result.file_name,
      });
      toast.success("Bill extracted. Verify fields below before saving.");
    } catch (err: any) {
      toast.error(err.message || "Failed to parse bill");
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmExtraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extractEdit) return;
    setLoading(true);
    try {
      await api.confirmBill({
        ...extractEdit,
        bill_month: Number(extractEdit.bill_month),
        bill_year: Number(extractEdit.bill_year),
        previous_reading: Number(extractEdit.previous_reading),
        current_reading: Number(extractEdit.current_reading),
        units_consumed: Number(extractEdit.units_consumed),
        total_amount: Number(extractEdit.total_amount),
        fixed_charges: Number(extractEdit.fixed_charges || 0),
        energy_charges: Number(extractEdit.energy_charges || 0),
        electricity_duty: Number(extractEdit.electricity_duty || 0),
        fuel_surcharge_fac: Number(extractEdit.fuel_surcharge_fac || 0),
        arrears: Number(extractEdit.arrears || 0),
        subsidies: Number(extractEdit.subsidies || 0),
        billing_days: Number(extractEdit.billing_days || 30),
      });
      setUploadResult(null);
      setExtractEdit(null);
      toast.success("Bill verified and committed!");
      await loadBills();
    } catch (err: any) {
      toast.error(err.message || "Failed to save verified bill");
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (bill: any) => {
    setEditingBillId(bill.id);
    setManualForm({
      discom_name: bill.discom_name || "APSPDCL",
      consumer_service_number: bill.consumer_service_number || "",
      bill_month: bill.bill_month,
      bill_year: bill.bill_year,
      previous_reading: Number(bill.previous_reading || 0),
      current_reading: Number(bill.current_reading || 0),
      units_consumed: Number(bill.units_consumed || 0),
      total_amount: Number(bill.total_amount || 0),
      fixed_charges: Number(bill.fixed_charges || 0),
      energy_charges: Number(bill.energy_charges || 0),
      electricity_duty: Number(bill.electricity_duty_tax || 0),
      fuel_surcharge_fac: Number(bill.fuel_adjustment_charges || 0),
      billing_days: Number(bill.billing_days || 30),
    });
    setShowManualModal(true);
  };

  const openNewManualModal = () => {
    setEditingBillId(null);
    setManualForm({
      discom_name: "APSPDCL",
      consumer_service_number: "",
      bill_month: new Date().getMonth() + 1,
      bill_year: new Date().getFullYear(),
      previous_reading: 0,
      current_reading: 0,
      units_consumed: 0,
      total_amount: 0,
      fixed_charges: 75,
      energy_charges: 0,
      electricity_duty: 0,
      fuel_surcharge_fac: 0,
      billing_days: 30,
    });
    setShowManualModal(true);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingBillId) {
        await api.updateBill(editingBillId, manualForm);
        toast.success("Bill updated successfully.");
      } else {
        await api.addBillManual(manualForm);
        toast.success("Bill added successfully.");
      }
      setShowManualModal(false);
      await loadBills();
    } catch (err: any) {
      toast.error(err.message || "Failed to save bill");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteBill(id);
      toast.success("Bill deleted.");
      await loadBills();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete bill");
    }
  };

  return (
    <div className="space-y-6">
      <Navbar
        title="Electricity Bill Management"
        subtitle="Upload PDF or image bills with OCR extraction, edit values, and audit billing history"
      />

      {/* Action Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6 rounded-2xl bg-white border border-slate-200 shadow-xs">
        <div>
          <h2 className="font-bold text-slate-900 text-base">Verified Billing History</h2>
          <p className="text-xs text-slate-500">
            {bills.length} billing cycle(s) registered in your account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".pdf,.png,.jpg,.jpeg"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{uploading ? "Extracting Bill..." : "Upload Bill (PDF / OCR)"}</span>
          </button>

          <button
            type="button"
            onClick={openNewManualModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Manual Entry</span>
          </button>
        </div>
      </div>

      {/* Extraction & Review Card */}
      {uploadResult && extractEdit && (
        <form
          onSubmit={handleConfirmExtraction}
          className="p-6 rounded-2xl bg-slate-900 text-white border border-emerald-500/50 shadow-xl space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-3 gap-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>Verify &amp; Edit Extracted Bill Before Saving</span>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
              {uploadResult.ocr_method} • Confidence: {uploadResult.extracted_data?.confidence_score ?? 0}%
            </span>
          </div>

          {uploadResult.validation?.warnings?.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-800/60 text-amber-200 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                <span>Validation Warnings</span>
              </p>
              {uploadResult.validation.warnings.map((w: string, i: number) => (
                <p key={i} className="pl-5">• {w}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Month</label>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={extractEdit.bill_month}
                onChange={(e) => setExtractEdit({ ...extractEdit, bill_month: Number(e.target.value) })}
                className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Year</label>
              <input
                type="number"
                min={2000}
                max={2100}
                required
                value={extractEdit.bill_year}
                onChange={(e) => setExtractEdit({ ...extractEdit, bill_year: Number(e.target.value) })}
                className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Units (kWh)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={extractEdit.units_consumed}
                onChange={(e) => setExtractEdit({ ...extractEdit, units_consumed: Number(e.target.value) })}
                className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 font-bold"
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Total Payable (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={extractEdit.total_amount}
                onChange={(e) => setExtractEdit({ ...extractEdit, total_amount: Number(e.target.value) })}
                className="w-full p-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-bold"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setUploadResult(null)}
              className="px-4 py-2 rounded-xl text-slate-400 hover:text-white text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-md shadow-emerald-500/20"
            >
              Confirm &amp; Commit Bill
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading electricity bills...</p>
        </div>
      ) : errorMsg ? (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {errorMsg}
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4">DISCOM</th>
                <th className="py-3 px-4">Meter Readings</th>
                <th className="py-3 px-4">Units</th>
                <th className="py-3 px-4">Fixed</th>
                <th className="py-3 px-4">Energy</th>
                <th className="py-3 px-4">Total Payable</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.map((bill) => (
                <tr key={bill.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {bill.bill_month}/{bill.bill_year}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                      {bill.discom_name || "APSPDCL"}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {bill.previous_reading} &rarr; {bill.current_reading}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-emerald-700">
                    {formatKWh(bill.units_consumed)}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {formatCurrency(bill.fixed_charges)}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {formatCurrency(bill.energy_charges)}
                  </td>
                  <td className="py-3.5 px-4 font-extrabold text-slate-900 text-sm">
                    {formatCurrency(bill.total_amount)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/bill-intelligence?billId=${bill.id}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                        title="AI Bill Intelligence"
                      >
                        <ScanSearch className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(bill)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                        title="Edit / Correct Bill"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(bill.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Delete Bill"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {bills.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    No electricity bills uploaded yet. Upload a bill or enter data manually.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Manual / Edit Entry Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-slate-900 text-base">
              {editingBillId ? "Correct Electricity Bill" : "Enter Monthly Electricity Bill"}
            </h3>

            <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">DISCOM</label>
                  <select
                    value={manualForm.discom_name}
                    onChange={(e) => setManualForm({ ...manualForm, discom_name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg bg-white"
                  >
                    <option value="APSPDCL">APSPDCL</option>
                    <option value="APCPDCL">APCPDCL</option>
                    <option value="APEPDCL">APEPDCL</option>
                    <option value="MSEDCL">MSEDCL</option>
                    <option value="BESCOM">BESCOM</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Month (1-12)</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    required
                    value={manualForm.bill_month}
                    onChange={(e) => setManualForm({ ...manualForm, bill_month: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Year</label>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    required
                    value={manualForm.bill_year}
                    onChange={(e) => setManualForm({ ...manualForm, bill_year: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Previous Reading</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={manualForm.previous_reading}
                    onChange={(e) => setManualForm({ ...manualForm, previous_reading: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Current Reading</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={manualForm.current_reading}
                    onChange={(e) => setManualForm({ ...manualForm, current_reading: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Billing Days</label>
                  <input
                    type="number"
                    min="1"
                    max="90"
                    required
                    value={manualForm.billing_days}
                    onChange={(e) => setManualForm({ ...manualForm, billing_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Units (kWh)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={manualForm.units_consumed}
                    onChange={(e) => setManualForm({ ...manualForm, units_consumed: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Fixed Charges (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualForm.fixed_charges}
                    onChange={(e) => setManualForm({ ...manualForm, fixed_charges: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Energy Charges (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualForm.energy_charges}
                    onChange={(e) => setManualForm({ ...manualForm, energy_charges: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Total Bill (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={manualForm.total_amount}
                    onChange={(e) => setManualForm({ ...manualForm, total_amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md shadow-emerald-600/20"
                >
                  {editingBillId ? "Update Bill" : "Save Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
