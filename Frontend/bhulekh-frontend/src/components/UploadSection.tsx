// ---------------------------------------------------------------------------
// UploadSection.tsx — Member 4: Document Upload Interface
//
// A professional, responsive drag-and-drop upload component for the
// Bhu Khata land record digitization platform.
//
// Features:
//   • Drag-and-drop file selection
//   • Browse Files button
//   • Client-side file validation (extension, MIME type, size)
//   • Selected file preview with name, type, size
//   • Remove / reset file before uploading
//   • Upload progress bar (real XHR progress via axios)
//   • Duplicate submission prevention
//   • Region selector (north_central, west, south, east)
//   • Clear error and success feedback
//   • Responsive for desktop, tablet, and mobile
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  FileText,
  FileImage,
  X,
  AlertCircle,
  CheckCircle2,
  HardDrive,
} from "lucide-react";
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  type Region,
  type ProcessingPhase,
  type UploadResponse,
} from "../types";
import { uploadDocument } from "../services/api";

// ---- Props ------------------------------------------------------------------

export interface UploadSectionProps {
  /** Called when upload + processing completes successfully */
  onComplete: (response: UploadResponse) => void;
  /** Called whenever the processing phase changes */
  onPhaseChange: (phase: ProcessingPhase, message?: string) => void;
  /** Current processing phase (controlled externally via UploadPage) */
  phase: ProcessingPhase;
  /** Incrementing counter to trigger a retry of the current file */
  retryTrigger?: number;
}

// ---- Helpers ----------------------------------------------------------------

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
}

function isAllowedExtension(name: string): boolean {
  const ext = getFileExtension(name);
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext);
}

function isAllowedMime(type: string): boolean {
  if (!type) return true; // Some browsers don't report MIME — allow and let backend decide
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(type);
}

function fileIcon(name: string) {
  const ext = getFileExtension(name);
  if ([".jpg", ".jpeg", ".png", ".tiff", ".tif"].includes(ext)) {
    return <FileImage className="h-5 w-5 text-blue-500" />;
  }
  return <FileText className="h-5 w-5 text-red-500" />;
}

const REGION_LABELS: Record<Region, string> = {
  north_central: "North / Central India",
  west: "Western India",
  south: "Southern India",
  east: "Eastern India",
};

// ---- Component --------------------------------------------------------------

export default function UploadSection({
  onComplete,
  onPhaseChange,
  phase,
  retryTrigger = 0,
}: UploadSectionProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [region, setRegion] = useState<Region>("north_central");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isUploading = phase === "uploading" || phase === "processing";

  // ---- Validation -----------------------------------------------------------

  const validateFile = useCallback((file: File): string | null => {
    if (!isAllowedExtension(file.name)) {
      return `Unsupported file format "${getFileExtension(file.name)}". Accepted formats: ${ALLOWED_EXTENSIONS.join(", ")}`;
    }
    if (!isAllowedMime(file.type)) {
      return `Invalid file type "${file.type}". Please upload a JPG, PNG, PDF, or TIFF document.`;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return `File size (${formatFileSize(file.size)}) exceeds the maximum limit of ${MAX_FILE_SIZE_LABEL}.`;
    }
    if (file.size === 0) {
      return "The selected file is empty. Please choose a valid document.";
    }
    return null;
  }, []);

  // ---- File selection -------------------------------------------------------

  const handleFileSelect = useCallback(
    (file: File) => {
      setError(null);
      const validationError = validateFile(file);
      if (validationError) {
        setError(validationError);
        setSelectedFile(null);
        return;
      }
      setSelectedFile(file);
      onPhaseChange("idle");
    },
    [validateFile, onPhaseChange],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFileSelect(file);
      // Reset so the same file can be re-selected
      e.target.value = "";
    },
    [handleFileSelect],
  );

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleRemoveFile = useCallback(() => {
    setSelectedFile(null);
    setError(null);
    setUploadProgress(0);
    onPhaseChange("idle");
  }, [onPhaseChange]);

  // ---- Drag-and-drop --------------------------------------------------------

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only leave if we actually leave the drop zone (not a child element)
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFileSelect(file);
    },
    [handleFileSelect],
  );

  // ---- Upload ---------------------------------------------------------------

  const handleUpload = useCallback(async () => {
    if (!selectedFile || isUploading) return;

    setError(null);
    setUploadProgress(0);
    onPhaseChange("uploading");

    const controller = new AbortController();
    abortRef.current = controller;

    const result = await uploadDocument({
      file: selectedFile,
      region,
      signal: controller.signal,
      onUploadProgress: (percent) => {
        setUploadProgress(percent);
        // Once upload bytes are fully sent, switch to processing phase
        if (percent >= 100) {
          onPhaseChange("processing");
        }
      },
    });

    abortRef.current = null;

    if (result.success) {
      onPhaseChange("completed");
      onComplete(result.data);
    } else {
      setError(result.message);
      onPhaseChange("failed", result.message);
    }
  }, [selectedFile, isUploading, region, onPhaseChange, onComplete]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setUploadProgress(0);
    onPhaseChange("idle");
  }, [onPhaseChange]);

  // Trigger upload again when parent increments retryTrigger
  const prevRetryRef = useRef(retryTrigger);
  useEffect(() => {
    if (retryTrigger > prevRetryRef.current) {
      prevRetryRef.current = retryTrigger;
      void handleUpload();
    }
  }, [retryTrigger, handleUpload]);

  // Abort any in-flight upload if the component unmounts
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // ---- Render ---------------------------------------------------------------

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Region selector */}
      <div className="mb-5">
        <label
          htmlFor="region-select"
          className="block text-sm font-medium text-gray-700 mb-1.5"
        >
          Document Region
        </label>
        <select
          id="region-select"
          value={region}
          onChange={(e) => setRegion(e.target.value as Region)}
          disabled={isUploading}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm
                     focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none
                     disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {(Object.entries(REGION_LABELS) as [Region, string][]).map(
            ([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ),
          )}
        </select>
      </div>

      {/* Drop zone */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          relative rounded-xl border-2 border-dashed p-8 text-center transition-all duration-200
          ${isDragging
            ? "border-blue-500 bg-blue-50 scale-[1.01]"
            : "border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100"
          }
          ${isUploading ? "pointer-events-none opacity-60" : "cursor-pointer"}
        `}
        onClick={!selectedFile && !isUploading ? handleBrowseClick : undefined}
        role="button"
        tabIndex={0}
        aria-label="Document upload area. Click or drag and drop a file."
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!selectedFile && !isUploading) handleBrowseClick();
          }
        }}
      >
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(",")}
          onChange={handleInputChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* Icon */}
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-100">
          <Upload className="h-7 w-7 text-blue-600" />
        </div>

        {/* Instructions */}
        <p className="text-base font-semibold text-gray-700">
          {isDragging ? "Drop your document here" : "Drag & drop your document here"}
        </p>
        <p className="mt-1 text-sm text-gray-500">or</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleBrowseClick();
          }}
          disabled={isUploading}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white
                     shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2
                     disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <HardDrive className="h-4 w-4" />
          Browse Files
        </button>

        {/* Supported formats */}
        <p className="mt-4 text-xs text-gray-400">
          Supported formats: JPG, PNG, PDF, TIFF — Max size: {MAX_FILE_SIZE_LABEL}
        </p>
      </div>

      {/* Selected file preview */}
      {selectedFile && (
        <div className="mt-4 flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          {fileIcon(selectedFile.name)}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-gray-800">
              {selectedFile.name}
            </p>
            <p className="text-xs text-gray-500">
              {selectedFile.type || "Unknown type"} •{" "}
              {formatFileSize(selectedFile.size)}
            </p>
          </div>
          {!isUploading && (
            <button
              type="button"
              onClick={handleRemoveFile}
              className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
              aria-label="Remove selected file"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Upload progress bar */}
      {isUploading && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
            <span>{phase === "uploading" ? "Uploading…" : "Processing document…"}</span>
            {phase === "uploading" && <span>{uploadProgress}%</span>}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
            {phase === "uploading" ? (
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            ) : (
              /* Indeterminate animation for processing — no fake percentage */
              <div className="h-full w-1/3 rounded-full bg-amber-500 animate-[indeterminate_1.5s_ease-in-out_infinite]" />
            )}
          </div>
          <style>{`
            @keyframes indeterminate {
              0% { transform: translateX(-100%); }
              100% { transform: translateX(400%); }
            }
          `}</style>
          <button
            type="button"
            onClick={handleCancel}
            className="mt-2 text-xs text-red-500 hover:text-red-700 underline transition-colors"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Success message (shown briefly after completion) */}
      {phase === "completed" && !error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3">
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-600" />
          <p className="text-sm text-green-700">
            Document uploaded and processed successfully.
          </p>
        </div>
      )}

      {/* Upload button */}
      {selectedFile && !isUploading && phase !== "completed" && (
        <button
          type="button"
          onClick={handleUpload}
          className="mt-5 w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm
                     hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2
                     transition-colors"
        >
          Upload Document
        </button>
      )}
    </div>
  );
}
