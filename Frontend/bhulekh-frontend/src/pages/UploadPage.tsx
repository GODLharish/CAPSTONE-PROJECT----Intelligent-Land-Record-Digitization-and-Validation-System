// ---------------------------------------------------------------------------
// UploadPage.tsx — The page that orchestrates UploadSection + ProcessingState
//
// This page manages the overall upload → processing → result lifecycle by
// keeping the shared ProcessingPhase state and passing it to both components.
// ---------------------------------------------------------------------------

import { useCallback, useState } from "react";
import UploadSection from "../components/UploadSection";
import ProcessingState from "../components/ProcessingState";
import type { ProcessingPhase, UploadResponse } from "../types";

export default function UploadPage() {
  const [phase, setPhase] = useState<ProcessingPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string>();
  const [result, setResult] = useState<UploadResponse>();
  const [resetCount, setResetCount] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  const handlePhaseChange = useCallback(
    (newPhase: ProcessingPhase, message?: string) => {
      setPhase(newPhase);
      if (newPhase === "failed" && message) {
        setErrorMessage(message);
      } else if (newPhase !== "failed") {
        setErrorMessage(undefined);
      }
    },
    [],
  );

  const handleComplete = useCallback((response: UploadResponse) => {
    setResult(response);
    setErrorMessage(undefined);
  }, []);

  const handleRetry = useCallback(() => {
    setErrorMessage(undefined);
    setRetryCount((c) => c + 1);
  }, []);

  const handleUploadAnother = useCallback(() => {
    setPhase("idle");
    setResult(undefined);
    setErrorMessage(undefined);
    setRetryCount(0);
    setResetCount((c) => c + 1);
  }, []);

  return (
    <div className="mx-auto max-w-4xl">
      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          Upload Land Record Document
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload a scanned land record document (Jamabandi, RoR, 7/12 extract,
          Patta/Chitta) for AI-powered extraction and cadastral validation.
        </p>
      </div>

      {/* Two-column layout on larger screens */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Upload section */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Document Upload
          </h2>
          <UploadSection
            key={resetCount}
            phase={phase}
            retryTrigger={retryCount}
            onPhaseChange={handlePhaseChange}
            onComplete={handleComplete}
          />
        </div>

        {/* Right: Processing state & results */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Processing Status
          </h2>
          <ProcessingState
            phase={phase}
            errorMessage={errorMessage}
            result={result}
            onRetry={handleRetry}
            onUploadAnother={handleUploadAnother}
          />
        </div>
      </div>
    </div>
  );
}
