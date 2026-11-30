// ---------------------------------------------------------------------------
// EditableFieldCard.tsx — Member 5: Editable Land-Record Field with Confidence
//
// Displays an extracted field with its AI confidence score, visually highlights
// uncertain fields (< 65% confidence or blank), allows inline human correction,
// and tracks modifications against the original AI-extracted value.
// ---------------------------------------------------------------------------

import { AlertCircle, CheckCircle2, Pencil, RotateCcw } from "lucide-react";

export interface EditableFieldCardProps {
  fieldKey: string;
  label: string;
  value: string;
  originalValue: string;
  confidence?: number;
  placeholder?: string;
  helperText?: string;
  multiline?: boolean;
  disabled?: boolean;
  onChange: (fieldKey: string, newValue: string) => void;
  onRevert: (fieldKey: string) => void;
}

const UNCERTAIN_THRESHOLD = 0.65;

export default function EditableFieldCard({
  fieldKey,
  label,
  value,
  originalValue,
  confidence,
  placeholder = "Enter value...",
  helperText,
  multiline = false,
  disabled = false,
  onChange,
  onRevert,
}: EditableFieldCardProps) {
  const isEdited = value !== originalValue;
  const isEmpty = !value.trim() || value.trim().toLowerCase() === "n/a";
  const isLowConfidence =
    confidence !== undefined && confidence < UNCERTAIN_THRESHOLD;
  const isUncertain = (isLowConfidence || isEmpty) && !isEdited;

  const confPct =
    confidence !== undefined ? Math.round(confidence * 100) : null;

  const containerClasses = isEdited
    ? "border-blue-400 bg-blue-50/40 ring-1 ring-blue-200"
    : isUncertain
      ? "border-amber-400 bg-amber-50/60 ring-1 ring-amber-200"
      : "border-gray-200 bg-white";

  return (
    <div
      className={`rounded-xl border p-3.5 transition-all ${containerClasses}`}
      data-uncertain={isUncertain ? "true" : "false"}
      data-edited={isEdited ? "true" : "false"}
    >
      {/* Top row: Label + Status Badges */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={`field-${fieldKey}`}
          className="text-xs font-semibold uppercase tracking-wide text-gray-700"
        >
          {label}
        </label>

        <div className="flex items-center gap-1.5">
          {isEdited && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
              <Pencil className="h-3 w-3" />
              Human Corrected
            </span>
          )}

          {isUncertain && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              <AlertCircle className="h-3 w-3" />
              Uncertain{confPct !== null ? ` (${confPct}%)` : ""}
            </span>
          )}

          {!isUncertain && !isEdited && confPct !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              {confPct}%
            </span>
          )}
        </div>
      </div>

      {/* Input or Textarea */}
      {multiline ? (
        <textarea
          id={`field-${fieldKey}`}
          rows={2}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => onChange(fieldKey, e.target.value)}
          className={`w-full rounded-lg border px-3 py-2 text-sm text-gray-900 shadow-xs transition-colors focus:outline-none focus:ring-2 ${
            isUncertain
              ? "border-amber-300 bg-white focus:border-amber-500 focus:ring-amber-200"
              : "border-gray-300 bg-white focus:border-emerald-500 focus:ring-emerald-200"
          } disabled:cursor-not-allowed disabled:bg-gray-100`}
        />
      ) : (
        <input
          id={`field-${fieldKey}`}
          type="text"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => onChange(fieldKey, e.target.value)}
          className={`w-full rounded-lg border px-3 py-2 text-sm text-gray-900 shadow-xs transition-colors focus:outline-none focus:ring-2 ${
            isUncertain
              ? "border-amber-300 bg-white focus:border-amber-500 focus:ring-amber-200"
              : "border-gray-300 bg-white focus:border-emerald-500 focus:ring-emerald-200"
          } disabled:cursor-not-allowed disabled:bg-gray-100`}
        />
      )}

      {/* Helper or Original AI value diff + Revert */}
      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
        {isEdited ? (
          <>
            <span className="truncate text-gray-500">
              AI original:{" "}
              <span className="line-through text-gray-400">
                {originalValue || "—"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onRevert(fieldKey)}
              disabled={disabled}
              className="inline-flex flex-shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              Revert
            </button>
          </>
        ) : (
          <span className="text-gray-400">
            {helperText ??
              (isUncertain
                ? "Low AI confidence — please verify against original scan."
                : "Extracted by AI")}
          </span>
        )}
      </div>
    </div>
  );
}
