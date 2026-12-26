import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Edit2, Eye, Plus, Search, Trash2, UserCheck, UserX } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import { CustomSelect } from "@/components/CustomSelect";
import { useLanguage } from "@/context/LanguageContext";
import type { Customer, CustomerListResponse, Loan, OverdueCustomerRow } from "@/types";
import { formatINR } from "@/utils/format";

interface FamilyMember {
  name: string;
  relation: string;
  phone: string;
}

interface CustomerFormState {
  full_name: string;
  gender: string;
  marital_status: string;
  mobile_number: string;
  alternate_mobile: string;
  address: string;
  city: string;
  requested_loan_amount: string;
  family_details: string;
  create_loan: boolean;
  advance_interest: string;
  disbursement_date: string;
  first_collection_date: string;
  duration_days: string;
  frequency: "DAILY" | "WEEKLY";
  disbursement_method: string;
  bank_name: string;
  reference_number: string;
}

const todayStr = () => new Date().toISOString().slice(0, 10);
const tomorrowStr = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

function addDays(isoDate: string, days: number): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

const emptyForm: CustomerFormState = {
  full_name: "",
  gender: "",
  marital_status: "",
  mobile_number: "",
  alternate_mobile: "",
  address: "",
  city: "",
  requested_loan_amount: "100000",
  family_details: "",
  create_loan: true,
  advance_interest: "12000",
  disbursement_date: todayStr(),
  first_collection_date: tomorrowStr(),
  duration_days: "100",
  frequency: "DAILY",
  disbursement_method: "Cash",
  bank_name: "",
  reference_number: "",
};

export function CustomersPage() {
  const { isTa } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [convertEnquiryId, setConvertEnquiryId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "trash">("active");
  const [modalOpen, setModalOpen] = useState(false);
  const [changesCompleteOpen, setChangesCompleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerFormState>(emptyForm);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [panFile, setPanFile] = useState<File | null>(null);
  const [chequeBookFile, setChequeBookFile] = useState<File | null>(null);
  const [loanAgreementFile, setLoanAgreementFile] = useState<File | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ label: string; url: string; isImage: boolean } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery<CustomerListResponse>({
    queryKey: ["customers", search, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (statusFilter === "active") params.set("is_active", "true");
      if (statusFilter === "inactive") params.set("is_active", "false");
      if (statusFilter === "trash") params.set("deleted", "true");
      return apiFetch<CustomerListResponse>(`/api/customers?${params.toString()}`);
    },
  });

  const { data: overdueList } = useQuery<OverdueCustomerRow[]>({
    queryKey: ["overdue", "all"],
    queryFn: () => apiFetch<OverdueCustomerRow[]>("/api/overdue"),
  });

  const { data: loansList } = useQuery<{ items: (Loan & { frequency?: string })[] }>({
    queryKey: ["loans", "customers-plan"],
    queryFn: () => apiFetch<{ items: (Loan & { frequency?: string })[] }>("/api/loans?limit=200"),
  });

  const loanByCustomer = new Map<number, Loan & { frequency?: string }>();
  loansList?.items.forEach((l) => {
    if (!loanByCustomer.has(l.customer_id)) {
      loanByCustomer.set(l.customer_id, l);
    }
  });

  const overdueByCustomer = new Map<number, OverdueCustomerRow>();
  for (const row of overdueList ?? []) {
    overdueByCustomer.set(row.customer_id, row);
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: CustomerFormState) => {
      const body = {
        full_name: payload.full_name,
        gender: payload.gender || null,
        marital_status: payload.marital_status || null,
        mobile_number: payload.mobile_number,
        alternate_mobile: payload.alternate_mobile || null,
        address: payload.address,
        city: payload.city,
        requested_loan_amount: payload.requested_loan_amount
          ? Number(payload.requested_loan_amount).toFixed(2)
          : null,
        family_details:
          familyMembers
            .filter((m) => m.name.trim() || m.relation.trim() || m.phone.trim())
            .map((m) => `${m.name.trim()} (${m.relation.trim() || "Family"}) - ${m.phone.trim()}`)
            .join(" | ") || null,
      };
      const saved = editingCustomer
        ? await apiFetch<Customer>(`/api/customers/${editingCustomer.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          })
        : await apiFetch<Customer>("/api/customers", {
            method: "POST",
            body: JSON.stringify(body),
          });

      if (photoFile) {
        const fd = new FormData();
        fd.append("file", photoFile);
        await apiFetch<Customer>(`/api/customers/${saved.id}/photo`, {
          method: "POST",
          body: fd,
        });
      }
      if (aadhaarFile) {
        const fd = new FormData();
        fd.append("file", aadhaarFile);
        await apiFetch<Customer>(`/api/customers/${saved.id}/documents?doc_type=aadhaar`, {
          method: "POST",
          body: fd,
        });
      }
      if (panFile) {
        const fd = new FormData();
        fd.append("file", panFile);
        await apiFetch<Customer>(`/api/customers/${saved.id}/documents?doc_type=pan`, {
          method: "POST",
          body: fd,
        });
      }
      if (chequeBookFile) {
        const fd = new FormData();
        fd.append("file", chequeBookFile);
        await apiFetch<Customer>(`/api/customers/${saved.id}/documents?doc_type=cheque_book`, {
          method: "POST",
          body: fd,
        });
      }
      if (loanAgreementFile) {
        const fd = new FormData();
        fd.append("file", loanAgreementFile);
        await apiFetch<Customer>(`/api/customers/${saved.id}/documents?doc_type=loan_agreement`, {
          method: "POST",
          body: fd,
        });
      }

      if (editingCustomer) {
        const loansRes = await apiFetch<{ items: Loan[] }>(
          `/api/loans?customer_id=${saved.id}&limit=1`
        );
        if (loansRes.items.length > 0 && payload.disbursement_date) {
          await apiFetch<Loan>(`/api/loans/${loansRes.items[0].id}`, {
            method: "PATCH",
            body: JSON.stringify({
              disbursement_date: payload.disbursement_date,
              first_collection_date: payload.first_collection_date || null,
              approved_amount: Number(payload.requested_loan_amount) > 0 ? Number(payload.requested_loan_amount).toFixed(2) : null,
              advance_interest: payload.advance_interest !== "" ? Number(payload.advance_interest).toFixed(2) : null,
              duration_days: Number(payload.duration_days) || null,
              frequency: payload.frequency || null,
            }),
          });
        } else if (loansRes.items.length === 0 && Number(payload.requested_loan_amount) > 0) {
          await apiFetch<Loan>("/api/loans", {
            method: "POST",
            body: JSON.stringify({
              customer_id: saved.id,
              approved_amount: Number(payload.requested_loan_amount).toFixed(2),
              advance_interest: Number(payload.advance_interest || 0).toFixed(2),
              disbursement_date: payload.disbursement_date,
              first_collection_date: payload.first_collection_date || null,
              duration_days: Number(payload.duration_days) || 100,
              frequency: payload.frequency || "DAILY",
              disbursement_method: payload.disbursement_method,
              bank_name: payload.bank_name || null,
              reference_number: payload.reference_number || null,
              activate_immediately: true,
            }),
          });
        }
      } else if (payload.create_loan && Number(payload.requested_loan_amount) > 0) {
        await apiFetch<Loan>("/api/loans", {
          method: "POST",
          body: JSON.stringify({
            customer_id: saved.id,
            approved_amount: Number(payload.requested_loan_amount).toFixed(2),
            advance_interest: Number(payload.advance_interest || 0).toFixed(2),
            disbursement_date: payload.disbursement_date,
            first_collection_date: payload.first_collection_date || null,
            duration_days: Number(payload.duration_days) || 100,
            frequency: payload.frequency || "DAILY",
            disbursement_method: payload.disbursement_method,
            bank_name: payload.bank_name || null,
            reference_number: payload.reference_number || null,
            activate_immediately: true,
          }),
        });
      }
      return saved;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setModalOpen(false);
      setChangesCompleteOpen(true);
      if (convertEnquiryId) {
        apiFetch(`/api/enquiries/${convertEnquiryId}/convert`, { method: "PATCH" })
          .then(() => queryClient.invalidateQueries({ queryKey: ["enquiries"] }))
          .catch(() => {});
        setConvertEnquiryId(null);
      }
      setEditingCustomer(null);
      setForm(emptyForm);
      setPhotoFile(null);
      setAadhaarFile(null);
      setPanFile(null);
      setChequeBookFile(null);
      setLoanAgreementFile(null);
      setFormError(null);
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : "Failed to save customer");
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      apiFetch<Customer>(`/api/customers/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      apiFetch<void>(`/api/customers/${id}?reason=${encodeURIComponent(reason)}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => {
      window.alert(err instanceof ApiError ? err.message : "Failed to delete customer");
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<Customer>(`/api/customers/${id}/restore`, {
        method: "POST",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => {
      window.alert(err instanceof ApiError ? err.message : "Failed to restore customer");
    },
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<void>(`/api/customers/${id}/permanent`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => {
      window.alert(err instanceof ApiError ? err.message : "Failed to permanently delete customer");
    },
  });

  useEffect(() => {
    const enqId = searchParams.get("convert_enquiry_id");
    if (enqId) {
      setConvertEnquiryId(enqId);
      setEditingCustomer(null);
      setFamilyMembers([]);
      const enqAmt = Number(searchParams.get("amount") ?? "100000") || 100000;
      const defaultInterest = Math.round(enqAmt * 0.12);
      setForm({
        ...emptyForm,
        full_name: searchParams.get("name") ?? "",
        mobile_number: searchParams.get("phone") ?? "",
        address: searchParams.get("address") ?? "",
        requested_loan_amount: String(enqAmt),
        advance_interest: String(defaultInterest),
      });
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    setForm(emptyForm);
    setFamilyMembers([]);
    setPhotoFile(null);
    setAadhaarFile(null);
    setPanFile(null);
    setChequeBookFile(null);
    setLoanAgreementFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    const parsedMembers: FamilyMember[] = c.family_details
      ? c.family_details.split("|").map((part) => {
          const match = part.trim().match(/^(.+?)\s*\((.+?)\)\s*-\s*(.*)$/);
          if (match) {
            return { name: match[1].trim(), relation: match[2].trim(), phone: match[3].trim() };
          }
          return { name: part.trim(), relation: "", phone: "" };
        })
      : [];
    setFamilyMembers(parsedMembers);
    setForm({
      full_name: c.full_name,
      gender: c.gender ?? "",
      marital_status: c.marital_status ?? "",
      mobile_number: c.mobile_number,
      alternate_mobile: c.alternate_mobile ?? "",
      address: c.address,
      city: c.city,
      requested_loan_amount: c.requested_loan_amount ?? "",
      family_details: c.family_details ?? "",
      create_loan: false,
      advance_interest: "12000",
      disbursement_date: todayStr(),
      first_collection_date: tomorrowStr(),
      duration_days: "100",
      frequency: "DAILY",
      disbursement_method: "Cash",
      bank_name: "",
      reference_number: "",
    });
    apiFetch<{ items: Loan[] }>(`/api/loans?customer_id=${c.id}&limit=1`)
      .then((res) => {
        if (res.items.length > 0) {
          const loan = res.items[0];
          setForm((prev) => ({
            ...prev,
            requested_loan_amount: String(loan.approved_amount ?? prev.requested_loan_amount),
            advance_interest: String(loan.advance_interest ?? prev.advance_interest),
            disbursement_date: loan.disbursement_date || prev.disbursement_date,
            first_collection_date: loan.first_collection_date || prev.first_collection_date,
            duration_days: String(loan.duration_days ?? 100),
            frequency: ((loan as { frequency?: string }).frequency === "WEEKLY" ? "WEEKLY" : "DAILY"),
            disbursement_method: loan.disbursement_method || prev.disbursement_method,
          }));
        }
      })
      .catch(() => {});
    setPhotoFile(null);
    setAadhaarFile(null);
    setPanFile(null);
    setChequeBookFile(null);
    setLoanAgreementFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    saveMutation.mutate(form);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {isTa ? "வாடிக்கையாளர்கள்" : "Customers"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {isTa
              ? "வாடிக்கையாளர் சுயவிவரங்கள், KYC விவரங்கள் மற்றும் நிலையை நிர்வகிக்கவும்"
              : "Manage borrower profiles, KYC details, and active status"}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#5b21b6] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6d28d9] sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <Plus className="h-4 w-4" />
          {isTa ? "வாடிக்கையாளர் சேர்" : "Add Customer"}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isTa
                ? "பெயர், கைபேசி எண் அல்லது வாடிக்கையாளர் எண்ணால் தேடு..."
                : "Search by name, mobile, or customer ID..."
            }
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {(["active", "inactive", "all", "trash"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                statusFilter === status
                  ? status === "trash"
                    ? "bg-red-600 text-white"
                    : "bg-[#5b21b6] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {isTa
                ? status === "active"
                  ? "செயலில்"
                  : status === "inactive"
                  ? "செயலற்றது"
                  : status === "trash"
                  ? "நீக்கியவை"
                  : "அனைத்தும்"
                : status === "trash"
                ? "Trash (30d)"
                : status}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isTa ? "வாடிக்கையாளர்கள் ஏற்றப்படுகின்றனர்..." : "Loading customers..."}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-red-600">
            {isTa ? "வாடிக்கையாளர்களை ஏற்ற முடியவில்லை." : "Failed to load customers."}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isTa ? "வாடிக்கையாளர்கள் இல்லை." : "No customers found."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3">{isTa ? "வாடிக்கையாளர் எண்" : "Customer ID"}</th>
                  <th className="px-4 py-3">{isTa ? "பெயர்" : "Name"}</th>
                  <th className="px-4 py-3">{isTa ? "கைபேசி" : "Mobile"}</th>
                  <th className="px-4 py-3">{isTa ? "ஊர்" : "City"}</th>
                  <th className="px-4 py-3">{isTa ? "திட்டம்" : "Plan"}</th>
                  <th className="whitespace-nowrap px-4 py-3">{isTa ? "தாமதம் / நிலுவை" : "Overdue / Pending"}</th>
                  <th className="px-4 py-3">{isTa ? "நிலை" : "Status"}</th>
                  <th className="px-4 py-3 text-right">{isTa ? "செயல்கள்" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/customers/${c.id}`)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {c.customer_code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{c.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.mobile_number}</td>
                    <td className="px-4 py-3 text-slate-600">{c.city}</td>
                    <td className="px-4 py-3">
                      {(() => {
                        const ln = loanByCustomer.get(c.id);
                        if (!ln) return <span className="text-slate-400">—</span>;
                        const isW = ln.frequency === "WEEKLY";
                        return (
                          <span className="inline-flex whitespace-nowrap rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-[#5b21b6]">
                            {isW
                              ? isTa ? `${ln.duration_days} வாரங்கள்` : `${ln.duration_days} Weeks`
                              : isTa ? `${ln.duration_days} நாட்கள்` : `${ln.duration_days} Days`}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      {overdueByCustomer.has(c.id) ? (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                          {formatINR(overdueByCustomer.get(c.id)!.overdue_amount)} ({overdueByCustomer.get(c.id)!.overdue_days}d)
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          c.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {c.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-2">
                        {statusFilter === "trash" ? (
                          <>
                            <span
                              className="mr-2 max-w-[160px] truncate rounded bg-red-50 px-2 py-0.5 text-xs text-red-700"
                              title={c.delete_reason || "No reason"}
                            >
                              {c.delete_reason || "No reason"}
                            </span>
                            <button
                              type="button"
                              onClick={() => restoreMutation.mutate(c.id)}
                              className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                              title="Restore Customer"
                            >
                              {isTa ? "மீட்டெடு" : "Restore"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Permanently delete ${c.full_name}? This cannot be undone.`)) {
                                  permanentDeleteMutation.mutate(c.id);
                                }
                              }}
                              className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-100"
                              title="Delete Forever"
                            >
                              {isTa ? "நிரந்தர நீக்கம்" : "Delete Forever"}
                            </button>
                          </>
                        ) : (
                          <>
                            <Link
                              to={`/customers/${c.id}`}
                              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                              title="View"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                toggleActiveMutation.mutate({
                                  id: c.id,
                                  is_active: !c.is_active,
                                })
                              }
                              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
                              title={c.is_active ? "Deactivate" : "Activate"}
                            >
                              {c.is_active ? (
                                <UserX className="h-4 w-4 text-amber-600" />
                              ) : (
                                <UserCheck className="h-4 w-4 text-emerald-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteReason("");
                                setDeleteTarget(c);
                              }}
                              className="rounded-md p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 lg:pl-64">
          <div className="mx-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingCustomer ? `Edit ${editingCustomer.customer_code}` : "Add New Customer & Create Finance"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4">
              <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {isTa ? "பாலினம்" : "Gender"}
                  </label>
                  <CustomSelect
                    value={form.gender}
                    onChange={(val) => setForm({ ...form, gender: val })}
                    placeholder={isTa ? "தேர்ந்தெடுக்கவும்" : "Select Gender"}
                    options={[
                      { value: "Male", label: isTa ? "ஆண்" : "Male" },
                      { value: "Female", label: isTa ? "பெண்" : "Female" },
                      { value: "Other", label: isTa ? "மற்றவை" : "Other" },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {isTa ? "திருமண நிலை" : "Marital Status"}
                  </label>
                  <CustomSelect
                    value={form.marital_status}
                    onChange={(val) => setForm({ ...form, marital_status: val })}
                    placeholder={isTa ? "தேர்ந்தெடுக்கவும்" : "Select Status"}
                    options={[
                      { value: "Single", label: isTa ? "திருமணமாகாதவர்" : "Single" },
                      { value: "Married", label: isTa ? "திருமணமானவர்" : "Married" },
                      { value: "Widowed", label: isTa ? "விதவை" : "Widowed" },
                      { value: "Divorced", label: isTa ? "விவாகரத்தானவர்" : "Divorced" },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.mobile_number}
                    onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Alternate Mobile
                  </label>
                  <input
                    type="text"
                    value={form.alternate_mobile}
                    onChange={(e) => setForm({ ...form, alternate_mobile: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Address *
                </label>
                <textarea
                  required
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Passport Size Photo
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Family Member Details
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setFamilyMembers([
                        ...familyMembers,
                        { name: "", relation: "", phone: "" },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Family Member Details
                  </button>
                </div>

                {familyMembers.length > 0 && (
                  <div className="space-y-2">
                    {familyMembers.map((member, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-7"
                      >
                        <input
                          type="text"
                          placeholder="Name"
                          value={member.name}
                          onChange={(e) => {
                            const next = [...familyMembers];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setFamilyMembers(next);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                        />
                        <input
                          type="text"
                          placeholder="Relation (e.g. Father)"
                          value={member.relation}
                          onChange={(e) => {
                            const next = [...familyMembers];
                            next[idx] = { ...next[idx], relation: e.target.value };
                            setFamilyMembers(next);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                        />
                        <input
                          type="text"
                          placeholder="Phone Number"
                          value={member.phone}
                          onChange={(e) => {
                            const next = [...familyMembers];
                            next[idx] = { ...next[idx], phone: e.target.value };
                            setFamilyMembers(next);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFamilyMembers(familyMembers.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg border border-red-200 bg-white px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Aadhaar Document
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setAadhaarFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                  />
                  {aadhaarFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          label: `Aadhaar — ${aadhaarFile.name}`,
                          url: URL.createObjectURL(aadhaarFile),
                          isImage: aadhaarFile.type.startsWith("image/"),
                        })
                      }
                      className="mt-1.5 block text-left"
                    >
                      {aadhaarFile.type.startsWith("image/") ? (
                        <img src={URL.createObjectURL(aadhaarFile)} alt="Aadhaar preview" className="h-16 w-24 rounded border border-slate-200 object-cover hover:opacity-80" />
                      ) : (
                        <span className="text-[11px] font-medium text-blue-700 underline truncate block">{aadhaarFile.name}</span>
                      )}
                    </button>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    PAN Document
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setPanFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                  />
                  {panFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          label: `PAN — ${panFile.name}`,
                          url: URL.createObjectURL(panFile),
                          isImage: panFile.type.startsWith("image/"),
                        })
                      }
                      className="mt-1.5 block text-left"
                    >
                      {panFile.type.startsWith("image/") ? (
                        <img src={URL.createObjectURL(panFile)} alt="PAN preview" className="h-16 w-24 rounded border border-slate-200 object-cover hover:opacity-80" />
                      ) : (
                        <span className="text-[11px] font-medium text-blue-700 underline truncate block">{panFile.name}</span>
                      )}
                    </button>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Cheque Book
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setChequeBookFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                  />
                  {chequeBookFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          label: `Cheque Book — ${chequeBookFile.name}`,
                          url: URL.createObjectURL(chequeBookFile),
                          isImage: chequeBookFile.type.startsWith("image/"),
                        })
                      }
                      className="mt-1.5 block text-left"
                    >
                      {chequeBookFile.type.startsWith("image/") ? (
                        <img src={URL.createObjectURL(chequeBookFile)} alt="Cheque Book preview" className="h-16 w-24 rounded border border-slate-200 object-cover hover:opacity-80" />
                      ) : (
                        <span className="text-[11px] font-medium text-blue-700 underline truncate block">{chequeBookFile.name}</span>
                      )}
                    </button>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Loan Agreement
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setLoanAgreementFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                  />
                  {loanAgreementFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          label: `Loan Agreement — ${loanAgreementFile.name}`,
                          url: URL.createObjectURL(loanAgreementFile),
                          isImage: loanAgreementFile.type.startsWith("image/"),
                        })
                      }
                      className="mt-1.5 block text-left"
                    >
                      {loanAgreementFile.type.startsWith("image/") ? (
                        <img src={URL.createObjectURL(loanAgreementFile)} alt="Loan Agreement preview" className="h-16 w-24 rounded border border-slate-200 object-cover hover:opacity-80" />
                      ) : (
                        <span className="text-[11px] font-medium text-blue-700 underline truncate block">{loanAgreementFile.name}</span>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <h3 className="pt-2 text-xs font-bold uppercase tracking-wide text-[#5b21b6]">
                {isTa ? "கடன் விவரங்கள்" : "Loan Details"}
              </h3>

              {(true) && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Loan Amount (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="e.g. 100000"
                      value={form.requested_loan_amount}
                      onChange={(e) =>
                        setForm({ ...form, requested_loan_amount: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Advance Interest Deduction (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.advance_interest}
                      onChange={(e) =>
                        setForm({ ...form, advance_interest: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Disbursement Date
                    </label>
                    <input
                      type="date"
                      value={form.disbursement_date}
                      onChange={(e) => {
                        const disb = e.target.value;
                        setForm({
                          ...form,
                          disbursement_date: disb,
                          first_collection_date: addDays(disb, 1),
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      First Collection Date
                    </label>
                    <input
                      type="date"
                      value={form.first_collection_date}
                      onChange={(e) =>
                        setForm({ ...form, first_collection_date: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700">
                        {form.frequency === "WEEKLY" ? "No. of Weeks" : "No. of Days"}
                      </label>
                      <div className="flex gap-1">
                        {[
                          { label: "60D", days: "60", freq: "DAILY" as const },
                          { label: "100D", days: "100", freq: "DAILY" as const },
                          { label: "10W", days: "10", freq: "WEEKLY" as const },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() =>
                              setForm({ ...form, duration_days: p.days, frequency: p.freq })
                            }
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                              form.duration_days === p.days && form.frequency === p.freq
                                ? "bg-[#5b21b6] text-white"
                                : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={form.duration_days}
                      onChange={(e) =>
                        setForm({ ...form, duration_days: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      End Date ({form.duration_days || 100}th Day)
                    </label>
                    <input
                      type="date"
                      readOnly
                      value={addDays(
                        form.first_collection_date || addDays(form.disbursement_date, 1),
                        Math.max(1, Number(form.duration_days) || 100) - 1
                      )}
                      className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-sm text-slate-700"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Disbursement Method
                    </label>
                    <select
                      value={form.disbursement_method}
                      onChange={(e) =>
                        setForm({ ...form, disbursement_method: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>
              )}
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {saveMutation.isPending ? "Saving..." : "Save Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="truncate text-sm font-bold text-slate-900">{previewDoc.label}</h2>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white"
              >
                Close
              </button>
            </div>
            <div className="mt-3 flex-1 overflow-auto rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center">
              {previewDoc.isImage ? (
                <img src={previewDoc.url} alt={previewDoc.label} className="max-h-full max-w-full object-contain" />
              ) : (
                <iframe src={previewDoc.url} title={previewDoc.label} className="h-full w-full" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 lg:pl-64"
          onClick={() => {
            setDeleteTarget(null);
            setDeleteReason("");
          }}
        >
          <div
            className="mx-auto w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              {isTa ? "வாடிக்கையாளரை நீக்கவா?" : "Delete Customer?"}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              <strong>{deleteTarget.full_name}</strong> ({deleteTarget.customer_code})
            </p>
            <div className="mt-4 text-left">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "நீக்குவதற்கான காரணம் *" : "Delete Reason *"}
              </label>
              <textarea
                rows={2}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder={isTa ? "காரணத்தை உள்ளிடவும்..." : "Enter reason for deleting..."}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                {isTa ? "30 நாட்களுக்கு Trash-ல் இருக்கும்." : "Moved to Trash for 30 days before permanent deletion."}
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteReason("");
                }}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {isTa ? "ரத்து" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={!deleteReason.trim()}
                onClick={() => {
                  deleteMutation.mutate({ id: deleteTarget.id, reason: deleteReason.trim() });
                  setDeleteTarget(null);
                  setDeleteReason("");
                }}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isTa ? "நீக்கு" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Changes Complete Popup */}
      {changesCompleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setChangesCompleteOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              {isTa ? "மாற்றங்கள் முடிந்தது" : "Changes Complete"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {isTa
                ? "வாடிக்கையாளர் விவரங்கள் வெற்றிகரமாக சேமிக்கப்பட்டன."
                : "Customer details have been saved successfully."}
            </p>
            <button
              type="button"
              onClick={() => setChangesCompleteOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#5b21b6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#6d28d9]"
            >
              {isTa ? "சரி" : "OK"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
