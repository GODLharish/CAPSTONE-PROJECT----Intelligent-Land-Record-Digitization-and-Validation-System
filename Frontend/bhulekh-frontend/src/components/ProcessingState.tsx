// ---------------------------------------------------------------------------
// ProcessingState.tsx — Member 4: Processing / Loading State Indicator
//
// Displays the current phase of the document upload & AI extraction pipeline.
// Shows meaningful status messages, loading indicators, error details, and
// action buttons (retry, upload another).
//
// Phases (mirror ProcessingPhase from types):
//   idle        → Waiting for a document to be selected
//   uploading   → File bytes being sent to backend
//   received    → Server acknowledged receipt (not used if sync processing)
//   processing  → Backend is running AI extraction + validation
//   completed   → Extraction & validation finished successfully
//   failed      → An error occurred at any stage
//
// IMPORTANT:
//   • No fake progress percentages are displayed.
//   • The processing phase shows an indeterminate spinner because the
//     backend processes synchronously and does not expose incremental
//     progress information.
// ---------------------------------------------------------------------------

import { Link } from "react-router-dom";
import {
  Clock,
  Upload,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCcw,
  FilePlus2,
  FileSearch,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import type {
  ProcessingPhase,
  UploadResponse,
  ValidationFlag,
  FieldResult,
} from "../types";

// ---- Props ------------------------------------------------------------------

export interface ProcessingStateProps {
  /** Current phase of the pipeline */
  phase: ProcessingPhase;
  /** Error message when phase is "failed" */
  errorMessage?: string;
  /** Full response data when phase is "completed" */
  result?: UploadResponse;
  /** Retry the last upload */
  onRetry: () => void;
  /** Reset everything to upload a new document */
  onUploadAnother: () => void;
}

// ---- Sub-components ---------------------------------------------------------

function Spinner({ className = "" }: { className?: string }) {
  return (
    <Loader2
      className={`animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}

function StatusBadge({
  status,
}: {
  status: "verified" | "flagged";
}) {
  if (status === "verified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
        <ShieldCheck className="h-3.5 w-3.5" />
        Verified
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
      <ShieldAlert className="h-3.5 w-3.5" />
      Flagged for Review
    </span>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const color =
    pct >= 80 ? "bg-green-500" : pct >= 65 ? "bg-amber-500" : "bg-red-500";

  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-200">
        <div
          className={`h-full rounded-full ${color} transition-all`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs text-gray-500">{pct}%</span>
    </div>
  );
}

function ValidationFlags({ flags }: { flags: ValidationFlag[] }) {
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        Validation Rules
      </h4>
      {flags.map((flag) => (
        <div
          key={flag.rule_name}
          className="flex items-start gap-2 text-sm"
        >
          {flag.passed ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-500" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" />
          )}
          <div>
            <span className="font-medium text-gray-700">
              {flag.rule_name.replace(/_/g, " ")}
            </span>
            <p className="text-xs text-gray-500">{flag.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ExtractedFields({ fields }: { fields: FieldResult[] }) {
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        Extracted Fields
      </h4>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                Field
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                Value
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                Confidence
              </th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {fields.map((f) => (
              <tr key={f.field_name}>
                <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-700">
                  {f.field_name.replace(/_/g, " ")}
                </td>
                <td className="max-w-[200px] truncate px-3 py-2 text-gray-600">
                  {typeof f.value === "object" && f.value !== null
                    ? JSON.stringify(f.value)
                    : String(f.value ?? "—")}
                </td>
                <td className="px-3 py-2">
                  <ConfidenceBar value={f.confidence} />
                </td>
                <td className="px-3 py-2">
                  {f.status === "confident" ? (
                    <span className="inline-block rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700">
                      Confident
                    </span>
                  ) : (
                    <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700">
                      Needs Review
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- Main component ---------------------------------------------------------

export default function ProcessingState({
  phase,
  errorMessage,
  result,
  onRetry,
  onUploadAnother,
}: ProcessingStateProps) {
  // ---- Phase: idle ----------------------------------------------------------
  if (phase === "idle") {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-gray-400">
        <Clock className="mb-3 h-10 w-10" />
        <p className="text-sm font-medium">Waiting for document upload</p>
        <p className="mt-1 text-xs">
          Select a land record document to begin extraction and validation.
        </p>
      </div>
    );
  }

  // ---- Phase: uploading -----------------------------------------------------
  if (phase === "uploading") {
    return (
      <div className="flex flex-col items-center justify-center py-10">
        <div className="relative mb-4">
          <Upload className="h-10 w-10 text-blue-500" />
          <Spinner className="absolute -right-2 -bottom-2 h-5 w-5 text-blue-400" />
        </div>
        <p className="text-sm font-semibold text-gray-700">
          Uploading document…
        </p>
        <p className="mt-1 text-xs text-gray-500">
          Sending your document to the server for processing.
        </p>
      </div>
    );
  }

  // ---- Phase: received (server acknowledged, pre-AI) ------------------------
  if (phase === "received") {
    return (
      <div className="flex flex-col items-center justify-center py-10">
        <CheckCircle2 className="mb-3 h-10 w-10 text-green-500" />
        <p className="text-sm font-semibold text-gray-700">
          Document received
        </p>
        <p className="mt-1 text-xs text-gray-500">
          Your document has been received. Preparing AI extraction…
        </p>
      </div>
    );
  }

  // ---- Phase: processing (AI extraction & validation running) ---------------
  if (phase === "processing") {
    return (
      <div className="flex flex-col items-center justify-center py-10">
        <Spinner className="mb-4 h-10 w-10 text-amber-500" />
        <p className="text-sm font-semibold text-gray-700">
          Processing document…
        </p>
        <p className="mt-1 max-w-sm text-center text-xs text-gray-500">
          The AI is extracting land record data and running cadastral validation
          rules. This may take a minute depending on document complexity.
        </p>
      </div>
    );
  }

  // ---- Phase: failed --------------------------------------------------------
  if (phase === "failed") {
    return (
      <div className="flex flex-col items-center justify-center py-10">
        <XCircle className="mb-3 h-10 w-10 text-red-500" />
        <p className="text-sm font-semibold text-gray-700">
          Processing failed
        </p>
        <p className="mt-1 max-w-sm text-center text-xs text-red-600">
          {errorMessage ?? "An unexpected error occurred. Please try again."}
        </p>
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white
                       shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2
                       transition-colors"
          >
            <RefreshCcw className="h-4 w-4" />
            Retry
          </button>
          <button
            type="button"
            onClick={onUploadAnother}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm
                       font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2
                       focus:ring-gray-300 focus:ring-offset-2 transition-colors"
          >
            <FilePlus2 className="h-4 w-4" />
            Upload Another
          </button>
        </div>
      </div>
    );
  }

  // ---- Phase: completed -----------------------------------------------------
  if (phase === "completed" && result) {
    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col items-center text-center sm:flex-row sm:text-left sm:gap-4">
          <CheckCircle2 className="h-10 w-10 text-green-500 flex-shrink-0" />
          <div>
            <h3 className="text-lg font-semibold text-gray-800">
              Extraction Complete
            </h3>
            <p className="mt-0.5 text-sm text-gray-500">
              Document <span className="font-medium">{result.filename}</span>{" "}
              has been processed successfully.
            </p>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            <p className="text-xs text-gray-500">Status</p>
            <div className="mt-1">
              <StatusBadge status={result.overall_status} />
            </div>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            <p className="text-xs text-gray-500">Overall Confidence</p>
            <p className="mt-1 text-lg font-bold text-gray-800">
              {Math.round(result.overall_confidence * 100)}%
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            <p className="text-xs text-gray-500">Region</p>
            <p className="mt-1 text-sm font-medium capitalize text-gray-700">
              {result.region.replace(/_/g, " ")}
            </p>
          </div>
        </div>

        {/* Extracted fields table */}
        {result.fields && result.fields.length > 0 && (
          <ExtractedFields fields={result.fields} />
        )}

        {/* Validation flags */}
        {result.validation_flags && result.validation_flags.length > 0 && (
          <ValidationFlags flags={result.validation_flags} />
        )}

        {/* Actions */}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to={`/review/${result.document_id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white
                       shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2
                       transition-colors"
          >
            <FileSearch className="h-4 w-4" />
            Review & Verify Extraction
          </Link>
          <button
            type="button"
            onClick={onUploadAnother}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700
                       shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-300 focus:ring-offset-2
                       transition-colors"
          >
            <FilePlus2 className="h-4 w-4" />
            Upload Another Document
          </button>
        </div>
      </div>
    );
  }

  // Fallback — should not happen
  return null;
}
