import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Edit2, Eye, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { useLanguage } from "@/context/LanguageContext";
import { formatDate, formatINR } from "@/utils/format";

interface Enquiry {
  id: number;
  full_name: string;
  mobile_number: string;
  address: string;
  requested_amount: string;
  notes: string | null;
  status: "PENDING" | "CONVERTED";
  converted_customer_id: number | null;
  created_at: string;
}

export function EnquiriesPage() {
  const { isTa } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [addOpen, setAddOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [viewEnquiry, setViewEnquiry] = useState<Enquiry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Enquiry | null>(null);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [convertTarget, setConvertTarget] = useState<Enquiry | null>(null);
  const [searchText, setSearchText] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { data: enquiries, isLoading } = useQuery<Enquiry[]>({
    queryKey: ["enquiries"],
    queryFn: () => apiFetch<Enquiry[]>("/api/enquiries"),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<Enquiry>(editingEnquiry ? `/api/enquiries/${editingEnquiry.id}` : "/api/enquiries", {
        method: editingEnquiry ? "PATCH" : "POST",
        body: JSON.stringify({
          full_name: fullName,
          mobile_number: mobile,
          address,
          requested_amount: Number(amount).toFixed(2),
          notes: notes || null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["enquiries"] });
      setAddOpen(false);
      setEditingEnquiry(null);
      setFullName("");
      setMobile("");
      setAddress("");
      setAmount("");
      setNotes("");
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to save enquiry");
    },
  });

  const openCreateModal = () => {
    setEditingEnquiry(null);
    setFullName("");
    setMobile("");
    setAddress("");
    setAmount("");
    setNotes("");
    setError(null);
    setAddOpen(true);
  };

  const openEditModal = (e: Enquiry) => {
    setEditingEnquiry(e);
    setFullName(e.full_name);
    setMobile(e.mobile_number);
    setAddress(e.address);
    setAmount(String(e.requested_amount));
    setNotes(e.notes ?? "");
    setError(null);
    setAddOpen(true);
  };

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/enquiries/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["enquiries"] }),
  });

  const handleConvertConfirm = () => {
    if (!convertTarget) return;
    const params = new URLSearchParams({
      convert_enquiry_id: String(convertTarget.id),
      name: convertTarget.full_name,
      phone: convertTarget.mobile_number,
      address: convertTarget.address,
      amount: convertTarget.requested_amount,
    });
    setConvertTarget(null);
    navigate(`/customers?${params.toString()}`);
  };

  const filteredEnquiries = (enquiries ?? []).filter((e) => {
    const q = searchText.trim().toLowerCase();
    if (
      q &&
      !e.full_name.toLowerCase().includes(q) &&
      !e.mobile_number.toLowerCase().includes(q) &&
      !e.address.toLowerCase().includes(q)
    ) {
      return false;
    }
    const createdIso = e.created_at.slice(0, 10);
    if (startDate && createdIso < startDate) return false;
    if (endDate && createdIso > endDate) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#5b21b6]">
            {isTa ? "விசாரணைகள் (Enquiries)" : "Enquiries"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {isTa
              ? "புதிய கடன் விசாரணைகளைப் பதிவு செய்து வாடிக்கையாளராக மாற்றவும்"
              : "Record loan enquiries and tick to convert them into customers"}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#5b21b6] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#6d28d9]"
        >
          <Plus className="h-4 w-4" />
          {isTa ? "புதிய விசாரணை" : "Add Enquiry"}
        </button>
      </div>

      {/* Search & Date Filter */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex sm:flex-wrap sm:items-end sm:gap-4">
        <div className="col-span-2 sm:min-w-[220px] sm:flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa ? "தேடு" : "Search"}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={isTa ? "பெயர், கைபேசி அல்லது முகவரி..." : "Name, phone, or address..."}
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa ? "தொடக்க தேதி" : "Start Date"}
          </label>
          <CustomDatePicker value={startDate} onChange={setStartDate} className="w-full sm:w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa ? "முடிவு தேதி" : "End Date"}
          </label>
          <CustomDatePicker value={endDate} onChange={setEndDate} className="w-full sm:w-40" />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isTa ? "ஏற்றப்படுகிறது..." : "Loading enquiries..."}
          </div>
        ) : filteredEnquiries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isTa ? "விசாரணைகள் இல்லை." : "No enquiries found."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-center">{isTa ? "மாற்று" : "Convert"}</th>
                  <th className="px-4 py-3">{isTa ? "பெயர்" : "Name"}</th>
                  <th className="px-4 py-3">{isTa ? "கைபேசி" : "Phone"}</th>
                  <th className="px-4 py-3">{isTa ? "முகவரி" : "Address"}</th>
                  <th className="px-4 py-3">{isTa ? "தொகை" : "Amount"}</th>
                  <th className="px-4 py-3">{isTa ? "நிலை" : "Status"}</th>
                  <th className="px-4 py-3">{isTa ? "தேதி" : "Date"}</th>
                  <th className="px-4 py-3 text-right">{isTa ? "செயல்கள்" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEnquiries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-center">
                      {e.status === "CONVERTED" ? (
                        <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-600" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const params = new URLSearchParams({
                              convert_enquiry_id: String(e.id),
                              name: e.full_name,
                              phone: e.mobile_number,
                              address: e.address,
                              amount: e.requested_amount,
                            });
                            navigate(`/customers?${params.toString()}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#5b21b6] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#6d28d9]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {isTa ? "மாற்று" : "Convert"}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{e.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{e.mobile_number}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{e.address}</td>
                    <td className="px-4 py-3 font-bold text-[#5b21b6]">
                      {formatINR(e.requested_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          e.status === "CONVERTED"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {e.status === "CONVERTED"
                          ? isTa ? "மாற்றப்பட்டது" : "Converted"
                          : isTa ? "நிலுவை" : "Pending"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDate(e.created_at.slice(0, 10))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewEnquiry(e)}
                          title={isTa ? "பார்" : "View"}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#5b21b6]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(e)}
                          title={isTa ? "திருத்து" : "Edit"}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-600"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(e)}
                          title={isTa ? "நீக்கு" : "Delete"}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Enquiry Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {editingEnquiry
                ? isTa ? "விசாரணையைத் திருத்து" : "Edit Enquiry"
                : isTa ? "புதிய விசாரணை சேர்" : "Add New Enquiry"}
            </h2>
            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "வாடிக்கையாளர் பெயர் *" : "Customer Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "கைபேசி எண் *" : "Phone Number *"}
                </label>
                <input
                  type="text"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "முகவரி *" : "Address *"}
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "கேட்கும் தொகை (₹) *" : "Requested Amount (₹) *"}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  {isTa ? "ரத்து" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="rounded-xl bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9]"
                >
                  {saveMutation.isPending
                    ? isTa ? "சேமிக்கிறது..." : "Saving..."
                    : isTa ? "சேமி" : "Save Enquiry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Enquiry Modal */}
      {viewEnquiry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setViewEnquiry(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {isTa ? "விசாரணை விவரங்கள்" : "Enquiry Details"}
              </h3>
              <button
                type="button"
                onClick={() => setViewEnquiry(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2">
                <span className="text-slate-500">{isTa ? "பெயர்" : "Name"}</span>
                <span className="font-semibold text-slate-900">{viewEnquiry.full_name}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2">
                <span className="text-slate-500">{isTa ? "கைபேசி" : "Phone"}</span>
                <span className="font-semibold text-slate-900">{viewEnquiry.mobile_number}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2">
                <span className="text-slate-500">{isTa ? "முகவரி" : "Address"}</span>
                <span className="font-semibold text-slate-900 text-right">{viewEnquiry.address}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2">
                <span className="text-slate-500">{isTa ? "தொகை" : "Amount"}</span>
                <span className="font-bold text-[#5b21b6]">{formatINR(viewEnquiry.requested_amount)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2">
                <span className="text-slate-500">{isTa ? "நிலை" : "Status"}</span>
                <span className="font-semibold text-slate-900">{viewEnquiry.status}</span>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setViewEnquiry(null)}
                className="rounded-xl bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9]"
              >
                {isTa ? "மூடு" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Enquiry Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 lg:pl-64"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="mx-auto w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              {isTa ? "விசாரணையை நீக்கவா?" : "Delete Enquiry?"}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              <strong>{deleteTarget.full_name}</strong> ({deleteTarget.mobile_number})
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {isTa ? "ரத்து" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteMutation.mutate(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                {isTa ? "நீக்கு" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Convert to Customer Popup */}
      {convertTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setConvertTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-purple-100 text-[#5b21b6]">
              <UserPlus className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              {isTa ? "வாடிக்கையாளராக மாற்றவா?" : "Convert to Customer"}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              <strong>{convertTarget.full_name}</strong> ({convertTarget.mobile_number}) —{" "}
              {formatINR(convertTarget.requested_amount)}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                {isTa ? "ரத்து" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={handleConvertConfirm}
                className="flex-1 rounded-xl bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9]"
              >
                {isTa ? "வாடிக்கையாளராக மாற்று" : "Convert to Customer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
