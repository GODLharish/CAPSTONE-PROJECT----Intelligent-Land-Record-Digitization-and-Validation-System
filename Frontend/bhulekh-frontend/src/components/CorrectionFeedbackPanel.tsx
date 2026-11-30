// ---------------------------------------------------------------------------
// CorrectionFeedbackPanel.tsx — Member 5: Correction-Feedback Workflow
//
// Displays pending human corrections (AI value -> Corrected value), allows
// adding reviewer remarks, submits verified data to the backend, and displays
// the in-context few-shot feedback loop history.
// ---------------------------------------------------------------------------

import {
  ArrowRight,
  CheckCheck,
  History,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import type { CorrectionExampleItem, FeedbackEntry } from "../types";

export interface PendingCorrection {
  fieldKey: string;
  label: string;
  originalValue: string;
  correctedValue: string;
}

export interface CorrectionFeedbackPanelProps {
  pendingCorrections: PendingCorrection[];
  reviewerNotes: string;
  onNotesChange: (notes: string) => void;
  submitting: boolean;
  submitError: string | null;
  lastFeedbackResult: {
    status: string;
    correctionsRecorded: number;
    entries: FeedbackEntry[];
    resolvedAt: string;
  } | null;
  recentFeedbackHistory: CorrectionExampleItem[];
  onSubmit: (markCommitted: boolean) => void;
}

export default function CorrectionFeedbackPanel({
  pendingCorrections,
  reviewerNotes,
  onNotesChange,
  submitting,
  submitError,
  lastFeedbackResult,
  recentFeedbackHistory,
  onSubmit,
}: CorrectionFeedbackPanelProps) {
  return (
    <div className="space-y-4">
      {/* Pending Corrections Card */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-gray-800">
              Correction-Feedback Workflow
            </h3>
          </div>
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
            {pendingCorrections.length} field
            {pendingCorrections.length === 1 ? "" : "s"} edited
          </span>
        </div>

        <p className="mt-1 text-xs text-gray-500">
          Human corrections are saved to the database and injected into future
          AI extraction prompts as few-shot learning examples.
        </p>

        {/* Diff list of edited fields */}
        {pendingCorrections.length > 0 ? (
          <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
            {pendingCorrections.map((item) => (
              <div
                key={item.fieldKey}
                className="rounded-lg border border-blue-200 bg-blue-50/50 p-2.5 text-xs"
              >
                <span className="font-semibold text-gray-700">
                  {item.label}
                </span>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-700 line-through">
                    {item.originalValue || "—"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-gray-400" />
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800">
                    {item.correctedValue || "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-3 text-center text-xs text-gray-500">
            No manual edits yet. You can edit any field on the left or approve
            the extraction as-is.
          </div>
        )}

        {/* Reviewer Notes */}
        <div className="mt-3">
          <label
            htmlFor="reviewer-notes"
            className="block text-xs font-medium text-gray-600"
          >
            Reviewer Notes (Optional)
          </label>
          <textarea
            id="reviewer-notes"
            rows={2}
            value={reviewerNotes}
            onChange={(e) => onNotesChange(e.target.value)}
            disabled={submitting}
            placeholder="e.g. Verified Khasra numbers and Kanal-Marla area against scanned Jamabandi..."
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        {/* Error banner */}
        {submitError && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {submitError}
          </div>
        )}

        {/* Submission Buttons */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={submitting}
            onClick={() => onSubmit(false)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-600 bg-white px-4 py-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCheck className="h-4 w-4" />
            )}
            Verify & Save
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => onSubmit(true)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Verify & Commit Record
          </button>
        </div>

        {/* Success confirmation */}
        {lastFeedbackResult && (
          <div className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
            <p className="font-semibold">
              Record marked as{" "}
              <span className="uppercase">{lastFeedbackResult.status}</span>!
            </p>
            <p className="mt-0.5 text-emerald-700">
              {lastFeedbackResult.correctionsRecorded > 0
                ? `${lastFeedbackResult.correctionsRecorded} correction(s) recorded into the AI few-shot feedback loop.`
                : "Extraction confirmed with no modifications needed."}
            </p>
          </div>
        )}
      </div>

      {/* Recent AI Feedback History */}
      {recentFeedbackHistory.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-gray-500" />
            <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-600">
              Recent Few-Shot Feedback Examples
            </h4>
          </div>
          <div className="mt-2.5 max-h-44 space-y-2 overflow-y-auto pr-1">
            {recentFeedbackHistory.slice(0, 5).map((ex) => (
              <div
                key={ex.id}
                className="rounded-lg border border-gray-100 bg-gray-50 px-2.5 py-2 text-[11px]"
              >
                <div className="flex items-center justify-between text-gray-500">
                  <span className="font-semibold text-gray-700">
                    {ex.field_name}
                  </span>
                  <span className="rounded bg-gray-200/70 px-1.5 py-0.5 text-[10px]">
                    {ex.region}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-gray-600">
                  <span className="line-through text-red-600">
                    {ex.wrong_value}
                  </span>
                  <ArrowRight className="h-3 w-3 text-gray-400" />
                  <span className="font-medium text-emerald-700">
                    {ex.corrected_value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
