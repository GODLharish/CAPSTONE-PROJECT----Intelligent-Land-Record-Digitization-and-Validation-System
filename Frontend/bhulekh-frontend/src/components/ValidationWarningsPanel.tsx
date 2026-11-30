// ---------------------------------------------------------------------------
// ValidationWarningsPanel.tsx — Member 5: Validation Warnings & Rule Checks
//
// Displays automated cadastral validation rule results, prominently
// highlighting failed rules / warnings so human reviewers know what to fix.
// ---------------------------------------------------------------------------

import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import type { ValidationFlag } from "../types";

export interface ValidationWarningsPanelProps {
  flags: ValidationFlag[];
}

const RULE_LABELS: Record<string, string> = {
  required_fields: "Required Fields Completeness",
  area_aggregation: "Plot Area Aggregation Arithmetic",
  fractional_share_sum: "Co-Owner Fractional Share Check",
  duplicate_detection: "Cadastral Duplicate Detection",
};

export default function ValidationWarningsPanel({
  flags,
}: ValidationWarningsPanelProps) {
  const failedFlags = flags.filter((f) => !f.passed);
  const passedFlags = flags.filter((f) => f.passed);

  if (flags.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Validation warnings"
      className={`rounded-xl border p-4 shadow-sm ${
        failedFlags.length > 0
          ? "border-amber-300 bg-amber-50/70"
          : "border-emerald-200 bg-emerald-50/60"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {failedFlags.length > 0 ? (
            <ShieldAlert className="h-5 w-5 text-amber-600" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          )}
          <h3 className="text-sm font-semibold text-gray-800">
            Cadastral Validation Summary
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
            failedFlags.length > 0
              ? "bg-amber-200/80 text-amber-900"
              : "bg-emerald-200/70 text-emerald-900"
          }`}
        >
          {failedFlags.length > 0
            ? `${failedFlags.length} Warning${failedFlags.length > 1 ? "s" : ""} Found`
            : "All Rules Passed"}
        </span>
      </div>

      {/* Warnings first */}
      {failedFlags.length > 0 && (
        <div className="mt-3 space-y-2">
          {failedFlags.map((flag) => (
            <div
              key={flag.rule_name}
              className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-white p-3"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                  {RULE_LABELS[flag.rule_name] ??
                    flag.rule_name.replace(/_/g, " ")}
                </p>
                <p className="mt-0.5 text-sm text-gray-700">{flag.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Passed rules */}
      {passedFlags.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {passedFlags.map((flag) => (
            <div
              key={flag.rule_name}
              className="flex items-start gap-2 rounded-lg border border-emerald-200/80 bg-white/80 px-3 py-2"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-800">
                  {RULE_LABELS[flag.rule_name] ??
                    flag.rule_name.replace(/_/g, " ")}
                </p>
                <p className="text-xs text-gray-500">{flag.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
