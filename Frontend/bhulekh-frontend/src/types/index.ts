// ---------------------------------------------------------------------------
// TypeScript interfaces for the Bhu Khata frontend.
// These mirror the backend Pydantic schemas (Backend/schemas/schemas.py)
// and the SQLAlchemy models (Backend/models/models.py).
// ---------------------------------------------------------------------------

/** Region selector — mirrors Backend RegionEnum */
export type Region = "north_central" | "west" | "south" | "east";

/** Document lifecycle status — mirrors Backend DocumentStatusEnum */
export type DocumentStatus =
  | "uploaded"
  | "processing"
  | "flagged"
  | "verified"
  | "committed"
  | "failed";

/** Landowner details extracted from document */
export interface LandownerDetails {
  name: string | null;
  address: string | null;
}

/** Plot area measurement */
export interface PlotArea {
  value: number | string;
  unit: string;
}

/** Ownership information */
export interface OwnershipDetails {
  ownership_type: string | null;
  share: string | null;
  notes: string | null;
}

/** Per-field confidence scores (0.0 – 1.0) */
export interface FieldConfidences {
  landowner_details: number;
  survey_number: number;
  khasra_number: number;
  khata_number: number;
  khatauni_number: number;
  plot_area: number;
  village: number;
  tehsil: number;
  district: number;
  ownership_details: number;
}

/** Full extracted record — mirrors ExtractedRecordSchema */
export interface ExtractedRecord {
  landowner_details: LandownerDetails;
  khata_number: string;
  khatauni_number: string;
  khasra_number: string;
  survey_number: string | null;
  village: string;
  tehsil: string;
  district: string;
  plot_area: PlotArea;
  ownership_details: OwnershipDetails | null;
  field_confidences: FieldConfidences | null;
}

/** Validation rule result */
export interface ValidationFlag {
  rule_name: string;
  passed: boolean;
  detail: string;
}

/** Per-field UI item returned by the validation engine */
export interface FieldResult {
  field_name: string;
  value: unknown;
  confidence: number;
  status: "confident" | "unsure";
}

/** Full upload + processing response from POST /upload */
export interface UploadResponse {
  document_id: string;
  filename: string;
  status: DocumentStatus;
  region: Region;
  extracted_data: ExtractedRecord;
  validation_flags: ValidationFlag[];
  fields: FieldResult[];
  overall_status: "verified" | "flagged";
  overall_confidence: number;
}

/** Error response returned on AI overload / rate limit */
export interface AIOverloadResponse {
  success: false;
  message: string;
}

/** Allowed upload file extensions (must match backend) */
export const ALLOWED_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".pdf",
  ".tiff",
  ".tif",
] as const;

/** Allowed MIME types corresponding to the extensions above */
export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
  "image/tiff",
] as const;

/** Maximum file size in bytes (10 MB — matches backend) */
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/** Human-readable max file size */
export const MAX_FILE_SIZE_LABEL = "10 MB";

/** Processing state for the UI state machine */
export type ProcessingPhase =
  | "idle"
  | "uploading"
  | "received"
  | "processing"
  | "completed"
  | "failed";

/** Summary item returned by GET /documents */
export interface DocumentListItem {
  document_id: string;
  filename: string;
  status: DocumentStatus;
  region: Region;
  uploaded_at: string | null;
  overall_confidence: number | null;
  landowner_name: string | null;
  khasra_number: string | null;
  village: string | null;
  failed_rules_count: number;
}

/** Full document detail returned by GET /documents/{id} */
export interface DocumentDetailResponse {
  document_id: string;
  filename: string;
  status: DocumentStatus;
  region: Region;
  uploaded_at: string | null;
  extracted_data: ExtractedRecord | null;
  fields: FieldResult[];
  validation_flags: ValidationFlag[];
  overall_confidence: number | null;
  verification?: {
    resolved: boolean;
    resolved_at: string | null;
    corrected_data: {
      corrections?: Record<string, unknown>;
      reviewer_notes?: string | null;
    } | null;
  } | null;
}

/** Payload sent to POST /documents/{id}/verify */
export interface VerificationSubmitPayload {
  corrections: Record<string, unknown>;
  reviewer_notes?: string;
  ocr_snippets?: Record<string, string>;
  mark_committed?: boolean;
}

/** Single recorded correction feedback item */
export interface FeedbackEntry {
  field_name: string;
  wrong_value: string;
  corrected_value: string;
}

/** Response from POST /documents/{id}/verify */
export interface VerificationSubmitResponse {
  document_id: string;
  filename: string;
  status: DocumentStatus;
  region: Region;
  extracted_data: ExtractedRecord;
  validation_flags: ValidationFlag[];
  fields: FieldResult[];
  overall_confidence: number;
  corrections_recorded: number;
  feedback_entries: FeedbackEntry[];
  resolved_at: string;
}

/** Stored correction example returned by GET /corrections */
export interface CorrectionExampleItem {
  id: string;
  region: string;
  field_name: string;
  ocr_snippet: string;
  wrong_value: string;
  corrected_value: string;
  created_at: string | null;
}
