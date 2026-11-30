// ---------------------------------------------------------------------------
// API service for Bhu Khata frontend → FastAPI backend communication.
//
// Uses axios for upload progress tracking via onUploadProgress.
// Base URL is read from VITE_API_BASE_URL (defaults to /api which is
// proxy-rewritten to http://localhost:8000 during development).
// ---------------------------------------------------------------------------

import axios, { AxiosError, type AxiosProgressEvent } from "axios";
import type {
  CorrectionExampleItem,
  DocumentDetailResponse,
  DocumentListItem,
  Region,
  UploadResponse,
  VerificationSubmitPayload,
  VerificationSubmitResponse,
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

const client = axios.create({
  baseURL: API_BASE,
  // Upload can take a while — the backend calls an AI model synchronously.
  // 5 minutes keeps us safe for large PDFs on slow Ollama inference.
  timeout: 300_000,
});

// ---- Friendly error messages ------------------------------------------------

const HTTP_MESSAGES: Record<number, string> = {
  400: "The server rejected the request. Please check the file and try again.",
  401: "Authentication required. Please sign in and try again.",
  403: "You do not have permission to upload documents.",
  413: "The file is too large. Maximum allowed size is 10 MB.",
  422: "The file could not be processed. Please ensure it is a valid document image.",
  429: "Too many requests. Please wait a moment before trying again.",
  500: "An internal server error occurred. Please try again later.",
  503: "The service is temporarily unavailable. Please try again in a few moments.",
};

function friendlyMessage(error: AxiosError): string {
  if (error.code === "ECONNABORTED" || error.message?.includes("timeout")) {
    return "The request timed out. The server may still be processing — please wait and try again.";
  }
  if (!error.response) {
    return "Unable to reach the server. Please check your network connection and try again.";
  }
  const status = error.response.status;

  // Try to extract backend detail message
  const data = error.response.data as Record<string, unknown> | undefined;
  if (data && typeof data.detail === "string") {
    return data.detail;
  }
  if (data && typeof data.message === "string") {
    return data.message;
  }

  return HTTP_MESSAGES[status] ?? `Unexpected error (HTTP ${status}). Please try again.`;
}

// ---- Upload API -------------------------------------------------------------

export interface UploadDocumentParams {
  file: File;
  region: Region;
  /** Called with 0–100 progress percentage during upload phase */
  onUploadProgress?: (percent: number) => void;
  /** AbortController signal to cancel the request */
  signal?: AbortSignal;
}

export interface UploadResult {
  success: true;
  data: UploadResponse;
}

export interface UploadError {
  success: false;
  message: string;
}

/**
 * Uploads a document to the backend for AI-powered extraction and validation.
 *
 * Maps to: POST /upload
 *   - multipart/form-data with field "file" and form field "region"
 *   - Backend validates extension, MIME type, and size (≤ 10 MB)
 *   - Returns extracted data + validation results synchronously
 */
export async function uploadDocument(
  params: UploadDocumentParams,
): Promise<UploadResult | UploadError> {
  const { file, region, onUploadProgress, signal } = params;

  const formData = new FormData();
  formData.append("file", file);
  formData.append("region", region);

  try {
    const response = await client.post<UploadResponse>("/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      signal,
      onUploadProgress: (event: AxiosProgressEvent) => {
        if (onUploadProgress && event.total) {
          const percent = Math.round((event.loaded * 100) / event.total);
          onUploadProgress(Math.min(percent, 100));
        }
      },
    });

    return { success: true, data: response.data };
  } catch (err) {
    if (axios.isCancel(err)) {
      return { success: false, message: "Upload was cancelled." };
    }
    if (axios.isAxiosError(err)) {
      return { success: false, message: friendlyMessage(err) };
    }
    return {
      success: false,
      message: "An unexpected error occurred. Please try again.",
    };
  }
}

// ---- Health check -----------------------------------------------------------

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await client.get("/health", { timeout: 5000 });
    return res.status === 200;
  } catch {
    return false;
  }
}

// ---- Extraction Review & Human Verification APIs (Member 5) ----------------

export async function listDocuments(
  status?: string,
): Promise<DocumentListItem[]> {
  const params = status ? { status } : undefined;
  const res = await client.get<{ documents: DocumentListItem[] }>("/documents", {
    params,
    timeout: 15_000,
  });
  return res.data.documents;
}

export async function getDocument(
  documentId: string,
): Promise<DocumentDetailResponse> {
  const res = await client.get<DocumentDetailResponse>(
    `/documents/${encodeURIComponent(documentId)}`,
    { timeout: 15_000 },
  );
  return res.data;
}

export function getDocumentImageUrl(documentId: string): string {
  const base = API_BASE.replace(/\/+$/, "");
  return `${base}/documents/${encodeURIComponent(documentId)}/image`;
}

export async function submitVerification(
  documentId: string,
  payload: VerificationSubmitPayload,
): Promise<
  | { success: true; data: VerificationSubmitResponse }
  | { success: false; message: string }
> {
  try {
    const res = await client.post<VerificationSubmitResponse>(
      `/documents/${encodeURIComponent(documentId)}/verify`,
      payload,
      { timeout: 30_000 },
    );
    return { success: true, data: res.data };
  } catch (err) {
    if (axios.isAxiosError(err)) {
      return { success: false, message: friendlyMessage(err) };
    }
    return {
      success: false,
      message: "Failed to submit verification corrections.",
    };
  }
}

export async function listCorrections(
  region?: string,
): Promise<CorrectionExampleItem[]> {
  const params = region ? { region } : undefined;
  const res = await client.get<{ corrections: CorrectionExampleItem[] }>(
    "/corrections",
    { params, timeout: 15_000 },
  );
  return res.data.corrections;
}
