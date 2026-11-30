// ---------------------------------------------------------------------------
// ExtractionReviewView.tsx — Member 5: Extraction Review & Human Verification
//
// Provides:
//   1. Review Queue (/review) — Filterable list of uploaded land records with
//      status, confidence, and failed validation rule counts.
//   2. Extraction Review Workspace (/review/:documentId) —
//      • Displays extracted land-record information
//      • Highlights uncertain fields (< 0.65 confidence or missing)
//      • Shows automated cadastral validation warnings
//      • Allows inline human corrections for landowner, Khasra, area, etc.
//      • Submits verified/corrected data to backend (POST /documents/{id}/verify)
//      • Correction-feedback workflow for in-context few-shot AI improvement
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSearch,
  FileText,
  Filter,
  Loader2,
  RefreshCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  getDocument,
  getDocumentImageUrl,
  listCorrections,
  listDocuments,
  submitVerification,
} from "../services/api";
import type {
  CorrectionExampleItem,
  DocumentDetailResponse,
  DocumentListItem,
  DocumentStatus,
  ExtractedRecord,
  FeedbackEntry,
} from "../types";
import EditableFieldCard from "../components/EditableFieldCard";
import ValidationWarningsPanel from "../components/ValidationWarningsPanel";
import CorrectionFeedbackPanel, {
  type PendingCorrection,
} from "../components/CorrectionFeedbackPanel";

// ---- Field definitions ------------------------------------------------------

interface FieldDescriptor {
  key: string;
  label: string;
  confidenceKey: keyof NonNullable<ExtractedRecord["field_confidences"]>;
  section: "owner" | "cadastral" | "area" | "geography";
  multiline?: boolean;
  placeholder?: string;
}

const FIELD_DESCRIPTORS: FieldDescriptor[] = [
  {
    key: "landowner_details.name",
    label: "Landowner Name(s)",
    confidenceKey: "landowner_details",
    section: "owner",
    multiline: true,
    placeholder: "e.g. राम कुमार, श्याम लाल",
  },
  {
    key: "landowner_details.address",
    label: "Landowner Address",
    confidenceKey: "landowner_details",
    section: "owner",
    placeholder: "Address if stated on record",
  },
  {
    key: "ownership_details.ownership_type",
    label: "Ownership Type",
    confidenceKey: "ownership_details",
    section: "owner",
    placeholder: "e.g. individual, joint, government",
  },
  {
    key: "ownership_details.share",
    label: "Ownership Share",
    confidenceKey: "ownership_details",
    section: "owner",
    placeholder: "e.g. 1/2, equal share",
  },
  {
    key: "ownership_details.notes",
    label: "Ownership Notes",
    confidenceKey: "ownership_details",
    section: "owner",
    multiline: true,
    placeholder: "Additional ownership remarks",
  },
  {
    key: "khasra_number",
    label: "Khasra Number(s)",
    confidenceKey: "khasra_number",
    section: "cadastral",
    multiline: true,
    placeholder: "e.g. 64//9/3/2/1, 10/2",
  },
  {
    key: "khata_number",
    label: "Khata / Khewat Number",
    confidenceKey: "khata_number",
    section: "cadastral",
    placeholder: "e.g. 12",
  },
  {
    key: "khatauni_number",
    label: "Khatauni Number(s)",
    confidenceKey: "khatauni_number",
    section: "cadastral",
    placeholder: "e.g. 7, 8, 10",
  },
  {
    key: "survey_number",
    label: "Survey Number",
    confidenceKey: "survey_number",
    section: "cadastral",
    placeholder: "Survey / Gat number if applicable",
  },
  {
    key: "plot_area.value",
    label: "Plot Area Value(s)",
    confidenceKey: "plot_area",
    section: "area",
    multiline: true,
    placeholder: "e.g. 5-8, 2-12, 8-0",
  },
  {
    key: "plot_area.unit",
    label: "Area Measurement Unit",
    confidenceKey: "plot_area",
    section: "area",
    placeholder: "e.g. Kanal-Marla, Bigha-Biswa, Hectare, Acre",
  },
  {
    key: "village",
    label: "Village / Mauza / Mohal",
    confidenceKey: "village",
    section: "geography",
    placeholder: "Village name",
  },
  {
    key: "tehsil",
    label: "Tehsil / Taluka",
    confidenceKey: "tehsil",
    section: "geography",
    placeholder: "Sub-district / Tehsil",
  },
  {
    key: "district",
    label: "District / Zilla",
    confidenceKey: "district",
    section: "geography",
    placeholder: "District name",
  },
];

function extractFlatValues(record: ExtractedRecord | null): Record<string, string> {
  if (!record) return {};
  return {
    "landowner_details.name": record.landowner_details?.name ?? "",
    "landowner_details.address": record.landowner_details?.address ?? "",
    "ownership_details.ownership_type":
      record.ownership_details?.ownership_type ?? "",
    "ownership_details.share": record.ownership_details?.share ?? "",
    "ownership_details.notes": record.ownership_details?.notes ?? "",
    khasra_number: record.khasra_number ?? "",
    khata_number: record.khata_number ?? "",
    khatauni_number: record.khatauni_number ?? "",
    survey_number: record.survey_number ?? "",
    "plot_area.value":
      record.plot_area?.value !== undefined && record.plot_area?.value !== null
        ? String(record.plot_area.value)
        : "",
    "plot_area.unit": record.plot_area?.unit ?? "",
    village: record.village ?? "",
    tehsil: record.tehsil ?? "",
    district: record.district ?? "",
  };
}

function StatusPill({ status }: { status: DocumentStatus }) {
  const styles: Record<DocumentStatus, string> = {
    flagged: "bg-amber-100 text-amber-800 border-amber-200",
    verified: "bg-emerald-100 text-emerald-800 border-emerald-200",
    committed: "bg-blue-100 text-blue-800 border-blue-200",
    processing: "bg-indigo-100 text-indigo-800 border-indigo-200",
    uploaded: "bg-gray-100 text-gray-700 border-gray-200",
    failed: "bg-red-100 text-red-800 border-red-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[status] ?? styles.uploaded
      }`}
    >
      {status === "flagged" && <ShieldAlert className="h-3.5 w-3.5" />}
      {(status === "verified" || status === "committed") && (
        <ShieldCheck className="h-3.5 w-3.5" />
      )}
      {status}
    </span>
  );
}

// ===========================================================================
// Review Queue View (when no documentId is selected)
// ===========================================================================

function ReviewQueue({
  onSelect,
}: {
  onSelect: (documentId: string) => void;
}) {
  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listDocuments(
        statusFilter === "all" ? undefined : statusFilter,
      );
      setDocs(data);
    } catch {
      setError("Could not load documents from backend. Ensure the API server is running.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.filename.toLowerCase().includes(q) ||
        (d.landowner_name ?? "").toLowerCase().includes(q) ||
        (d.khasra_number ?? "").toLowerCase().includes(q) ||
        (d.village ?? "").toLowerCase().includes(q),
    );
  }, [docs, searchQuery]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Extraction Review & Human Verification
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Inspect AI-extracted land records, resolve uncertain fields &
            cadastral warnings, and feed human corrections back to the model.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchQueue}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCcw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Queue
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="mr-1 h-4 w-4 text-gray-400" />
          {[
            { id: "all", label: "All Records" },
            { id: "flagged", label: "Flagged for Review" },
            { id: "verified", label: "Verified" },
            { id: "committed", label: "Committed" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab.id
                  ? "bg-emerald-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search owner, Khasra, village..."
            className="w-full rounded-lg border border-gray-300 py-1.5 pr-3 pl-9 text-xs text-gray-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Table / Empty state */}
      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-gray-200 bg-white py-16">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
          <span className="ml-2.5 text-sm text-gray-500">
            Loading verification queue…
          </span>
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white py-14 text-center">
          <FileSearch className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm font-medium text-gray-700">
            No land records match this filter
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Upload a document first or switch the status filter above.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Document
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Landowner & Khasra
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Village
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Confidence
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredDocs.map((doc) => {
                  const pct =
                    doc.overall_confidence !== null
                      ? Math.round(doc.overall_confidence * 100)
                      : null;
                  return (
                    <tr
                      key={doc.document_id}
                      className="transition-colors hover:bg-gray-50/80"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 flex-shrink-0 text-gray-400" />
                          <div>
                            <p className="max-w-[200px] truncate font-medium text-gray-800">
                              {doc.filename}
                            </p>
                            <p className="text-[11px] uppercase text-gray-400">
                              {doc.region.replace(/_/g, " ")}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-[200px] truncate text-xs font-medium text-gray-800">
                          {doc.landowner_name || "—"}
                        </p>
                        <p className="max-w-[200px] truncate text-[11px] text-gray-500">
                          Khasra: {doc.khasra_number || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {doc.village || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {pct !== null ? (
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                pct >= 80
                                  ? "text-emerald-700"
                                  : pct >= 65
                                    ? "text-amber-700"
                                    : "text-red-600"
                              }`}
                            >
                              {pct}%
                            </span>
                            {doc.failed_rules_count > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                <AlertTriangle className="h-3 w-3" />
                                {doc.failed_rules_count}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={doc.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelect(doc.document_id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Review & Verify
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ===========================================================================
// Main ExtractionReviewView Component
// ===========================================================================

export default function ExtractionReviewView() {
  const { documentId } = useParams<{ documentId?: string }>();
  const navigate = useNavigate();

  const [doc, setDoc] = useState<DocumentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Editable form state
  const [originalValues, setOriginalValues] = useState<Record<string, string>>({});
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [reviewerNotes, setReviewerNotes] = useState("");

  // Preview & feedback state
  const [showPreview, setShowPreview] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastFeedbackResult, setLastFeedbackResult] = useState<{
    status: string;
    correctionsRecorded: number;
    entries: FeedbackEntry[];
    resolvedAt: string;
  } | null>(null);
  const [recentFeedbackHistory, setRecentFeedbackHistory] = useState<
    CorrectionExampleItem[]
  >([]);

  // Fetch document details when documentId changes
  const loadDocumentDetail = useCallback(async (id: string) => {
    setLoading(true);
    setLoadError(null);
    setLastFeedbackResult(null);
    setSubmitError(null);

    try {
      const detail = await getDocument(id);
      setDoc(detail);
      const flat = extractFlatValues(detail.extracted_data);
      setOriginalValues(flat);
      setFormValues(flat);
      setReviewerNotes(detail.verification?.corrected_data?.reviewer_notes ?? "");

      try {
        const history = await listCorrections(detail.region);
        setRecentFeedbackHistory(history);
      } catch {
        // Non-critical if feedback history fails
      }
    } catch {
      setLoadError(
        "Unable to load this land record. Verify the document ID and ensure the backend is running.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (documentId) {
      loadDocumentDetail(documentId);
    } else {
      setDoc(null);
    }
  }, [documentId, loadDocumentDetail]);

  const handleFieldChange = useCallback((fieldKey: string, newValue: string) => {
    setFormValues((prev) => ({ ...prev, [fieldKey]: newValue }));
  }, []);

  const handleFieldRevert = useCallback(
    (fieldKey: string) => {
      setFormValues((prev) => ({
        ...prev,
        [fieldKey]: originalValues[fieldKey] ?? "",
      }));
    },
    [originalValues],
  );

  // Compute pending corrections diff
  const pendingCorrections = useMemo<PendingCorrection[]>(() => {
    const diffs: PendingCorrection[] = [];
    for (const desc of FIELD_DESCRIPTORS) {
      const orig = originalValues[desc.key] ?? "";
      const curr = formValues[desc.key] ?? "";
      if (orig !== curr) {
        diffs.push({
          fieldKey: desc.key,
          label: desc.label,
          originalValue: orig,
          correctedValue: curr,
        });
      }
    }
    return diffs;
  }, [originalValues, formValues]);

  // Count uncertain fields (< 0.65 or empty)
  const uncertainCount = useMemo(() => {
    if (!doc?.extracted_data?.field_confidences) return 0;
    const confs = doc.extracted_data.field_confidences;
    return FIELD_DESCRIPTORS.filter((desc) => {
      const val = formValues[desc.key] ?? "";
      const isEdited = val !== (originalValues[desc.key] ?? "");
      if (isEdited) return false;
      const conf = confs[desc.confidenceKey];
      const isEmpty = !val.trim() || val.trim().toLowerCase() === "n/a";
      return isEmpty || (conf !== undefined && conf < 0.65);
    }).length;
  }, [doc, formValues, originalValues]);

  const handleSubmit = async (markCommitted: boolean) => {
    if (!documentId) return;
    setSubmitting(true);
    setSubmitError(null);

    const correctionsMap: Record<string, unknown> = {};
    for (const item of pendingCorrections) {
      correctionsMap[item.fieldKey] = item.correctedValue;
    }

    const res = await submitVerification(documentId, {
      corrections: correctionsMap,
      reviewer_notes: reviewerNotes.trim() || undefined,
      mark_committed: markCommitted,
    });

    setSubmitting(false);

    if (!res.success) {
      setSubmitError(res.message);
      return;
    }

    const updated = res.data;
    setDoc((prev) =>
      prev
        ? {
            ...prev,
            status: updated.status,
            extracted_data: updated.extracted_data,
            validation_flags: updated.validation_flags,
            fields: updated.fields,
            overall_confidence: updated.overall_confidence,
          }
        : null,
    );

    const updatedFlat = extractFlatValues(updated.extracted_data);
    setOriginalValues(updatedFlat);
    setFormValues(updatedFlat);
    setLastFeedbackResult({
      status: updated.status,
      correctionsRecorded: updated.corrections_recorded,
      entries: updated.feedback_entries,
      resolvedAt: updated.resolved_at,
    });

    try {
      const history = await listCorrections(updated.region);
      setRecentFeedbackHistory(history);
    } catch {
      // Ignore non-critical refresh error
    }
  };

  // If no documentId in route, render the Review Queue
  if (!documentId) {
    return (
      <ReviewQueue onSelect={(id) => navigate(`/review/${id}`)} />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        <span className="ml-3 text-sm font-medium text-gray-600">
          Loading extracted land record…
        </span>
      </div>
    );
  }

  if (loadError || !doc) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <button
          type="button"
          onClick={() => navigate("/review")}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Review Queue
        </button>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {loadError ?? "Document not found."}
        </div>
      </div>
    );
  }

  const confPct =
    doc.overall_confidence !== null
      ? Math.round(doc.overall_confidence * 100)
      : null;
  const isPdf = doc.filename.toLowerCase().endsWith(".pdf");
  const imageUrl = getDocumentImageUrl(doc.document_id);

  const renderSection = (
    title: string,
    section: FieldDescriptor["section"],
  ) => {
    const items = FIELD_DESCRIPTORS.filter((d) => d.section === section);
    return (
      <div className="space-y-3">
        <h3 className="border-b border-gray-200 pb-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
          {title}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((desc) => (
            <div
              key={desc.key}
              className={desc.multiline ? "sm:col-span-2" : undefined}
            >
              <EditableFieldCard
                fieldKey={desc.key}
                label={desc.label}
                value={formValues[desc.key] ?? ""}
                originalValue={originalValues[desc.key] ?? ""}
                confidence={
                  doc.extracted_data?.field_confidences?.[desc.confidenceKey]
                }
                multiline={desc.multiline}
                placeholder={desc.placeholder}
                disabled={submitting}
                onChange={handleFieldChange}
                onRevert={handleFieldRevert}
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/review")}
            className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-100"
            title="Back to Review Queue"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-gray-800">
                {doc.filename}
              </h1>
              <StatusPill status={doc.status} />
            </div>
            <p className="mt-0.5 text-xs text-gray-500">
              Region:{" "}
              <span className="font-medium uppercase">
                {doc.region.replace(/_/g, " ")}
              </span>
              {confPct !== null && (
                <>
                  {" "}
                  • Overall AI Confidence:{" "}
                  <span
                    className={`font-semibold ${
                      confPct >= 80
                        ? "text-emerald-700"
                        : confPct >= 65
                          ? "text-amber-700"
                          : "text-red-600"
                    }`}
                  >
                    {confPct}%
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPreview((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          {showPreview ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              Hide Source Scan
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              Show Source Scan
            </>
          )}
        </button>
      </div>

      {/* Validation Warnings Panel */}
      <ValidationWarningsPanel flags={doc.validation_flags} />

      {/* Uncertain Fields Callout */}
      {uncertainCount > 0 ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
          <span>
            <strong>{uncertainCount} uncertain field(s)</strong> are highlighted
            in amber below (confidence &lt; 65% or missing). Please verify and
            correct them against the source scan.
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-600" />
          <span>
            All extracted fields meet the confidence threshold or have been
            reviewed.
          </span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left/Center: Editable Land-Record Form */}
        <div
          className={`space-y-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm ${
            showPreview ? "lg:col-span-7" : "lg:col-span-8"
          }`}
        >
          {renderSection("Landowner & Ownership Details", "owner")}
          {renderSection("Cadastral Identifiers", "cadastral")}
          {renderSection("Plot Area & Measurement", "area")}
          {renderSection("Administrative Geography", "geography")}
        </div>

        {/* Right Column: Source Preview + Correction-Feedback Workflow */}
        <div
          className={`space-y-5 ${
            showPreview ? "lg:col-span-5" : "lg:col-span-4"
          }`}
        >
          {showPreview && (
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-200 bg-gray-50 px-4 py-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                  Original Scanned Document
                </h3>
              </div>
              <div className="flex max-h-96 items-center justify-center overflow-auto bg-gray-100 p-2">
                {isPdf ? (
                  <iframe
                    src={imageUrl}
                    title={`Preview of ${doc.filename}`}
                    className="h-88 w-full rounded border-0"
                  />
                ) : (
                  <img
                    src={imageUrl}
                    alt={`Scanned record ${doc.filename}`}
                    className="max-h-88 w-auto rounded object-contain"
                  />
                )}
              </div>
            </div>
          )}

          <CorrectionFeedbackPanel
            pendingCorrections={pendingCorrections}
            reviewerNotes={reviewerNotes}
            onNotesChange={setReviewerNotes}
            submitting={submitting}
            submitError={submitError}
            lastFeedbackResult={lastFeedbackResult}
            recentFeedbackHistory={recentFeedbackHistory}
            onSubmit={handleSubmit}
          />
        </div>
      </div>
    </div>
  );
}
