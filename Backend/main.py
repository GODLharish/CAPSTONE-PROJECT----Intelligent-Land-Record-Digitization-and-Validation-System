"""
FastAPI application entry point for the Bhu Khata backend.

Provides:
  - GET  /health           — Service health check
  - POST /upload           — Upload a document for AI extraction + cadastral validation
  - GET  /documents/{id}   — Retrieve a processed document and its results
"""

import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ai_service import extract_document_data
from database import get_db, init_db
from models import (
    CorrectionExample,
    Document,
    DocumentStatusEnum,
    ExtractedRecord,
    RegionEnum,
    ValidationResult,
    VerificationTask,
)
from schemas.schemas import CommitRequest
from validation_engine import run_all_validations

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", Path(__file__).resolve().parent / "uploaded_images"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf", ".tiff", ".tif"}
ALLOWED_REGIONS = {r.value for r in RegionEnum}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Bhu Khata — Land Record Digitization API",
    description="AI-powered digitization and validation of Indian land records.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/upload")
def upload_document(
    file: UploadFile = File(...),
    region: str = Form("north_central"),
    db: Session = Depends(get_db),
):
    """Upload a scanned land record document for AI extraction and validation."""
    if region not in ALLOWED_REGIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported region '{region}'. Allowed: {', '.join(sorted(ALLOWED_REGIONS))}",
        )

    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided.")

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content = file.file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File size exceeds the {MAX_FILE_SIZE // (1024 * 1024)} MB limit.",
        )
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    doc_id = uuid.uuid4()
    dest = UPLOAD_DIR / f"{doc_id}{ext}"
    dest.write_bytes(content)

    doc = Document(
        id=doc_id,
        filename=file.filename,
        region=region,
        status=DocumentStatusEnum.processing,
        image_path=str(dest),
    )
    db.add(doc)
    db.commit()

    try:
        extracted_data = extract_document_data(str(dest), region=region)
    except Exception as exc:
        doc.status = DocumentStatusEnum.failed
        db.commit()
        raise HTTPException(status_code=500, detail=f"AI extraction failed: {str(exc)}")

    if isinstance(extracted_data, dict) and extracted_data.get("success") is False:
        doc.status = DocumentStatusEnum.failed
        db.commit()
        raise HTTPException(
            status_code=503,
            detail=extracted_data.get("message", "AI service temporarily unavailable."),
        )

    validation_flags, fields, overall_status, overall_confidence = run_all_validations(
        db, str(doc_id), extracted_data
    )

    record = ExtractedRecord(
        id=uuid.uuid4(),
        document_id=doc_id,
        landowner_details=extracted_data.get("landowner_details"),
        survey_number=extracted_data.get("survey_number"),
        khasra_number=extracted_data.get("khasra_number"),
        khata_number=extracted_data.get("khata_number"),
        khatauni_number=extracted_data.get("khatauni_number"),
        plot_area=extracted_data.get("plot_area"),
        village=extracted_data.get("village"),
        tehsil=extracted_data.get("tehsil"),
        district=extracted_data.get("district"),
        ownership_details=extracted_data.get("ownership_details"),
        field_confidences=extracted_data.get("field_confidences"),
        overall_confidence=overall_confidence,
    )
    db.add(record)

    for flag in validation_flags:
        db.add(
            ValidationResult(
                id=uuid.uuid4(),
                document_id=doc_id,
                rule_name=flag["rule_name"],
                passed=flag["passed"],
                detail=flag.get("detail"),
            )
        )

    doc.status = DocumentStatusEnum[overall_status]
    db.commit()

    return {
        "document_id": str(doc_id),
        "filename": file.filename,
        "status": doc.status.value,
        "region": region,
        "extracted_data": extracted_data,
        "validation_flags": validation_flags,
        "fields": fields,
        "overall_status": overall_status,
        "overall_confidence": overall_confidence,
    }


def _build_extracted_dict(record: ExtractedRecord) -> Dict[str, Any]:
    return {
        "landowner_details": record.landowner_details or {"name": None, "address": None},
        "khasra_number": record.khasra_number or "",
        "khata_number": record.khata_number or "",
        "khatauni_number": record.khatauni_number or "",
        "survey_number": record.survey_number,
        "village": record.village or "",
        "tehsil": record.tehsil or "",
        "district": record.district or "",
        "plot_area": record.plot_area or {"value": "", "unit": ""},
        "ownership_details": record.ownership_details,
        "field_confidences": record.field_confidences,
    }


def _get_nested_field(data: Dict[str, Any], field_path: str) -> Any:
    parts = field_path.split(".")
    cur: Any = data
    for part in parts:
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


def _set_nested_field(data: Dict[str, Any], field_path: str, value: Any) -> None:
    parts = field_path.split(".")
    cur = data
    for part in parts[:-1]:
        if part not in cur or not isinstance(cur[part], dict):
            cur[part] = {}
        cur = cur[part]
    cur[parts[-1]] = value


@app.get("/documents")
def list_documents(
    status: Optional[str] = Query(default=None, description="Filter by document status (e.g. flagged, verified)"),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List uploaded documents with extraction confidence and review metadata."""
    query = db.query(Document).order_by(Document.uploaded_at.desc())
    if status:
        if status not in {s.value for s in DocumentStatusEnum}:
            raise HTTPException(status_code=400, detail=f"Invalid status filter '{status}'.")
        query = query.filter(Document.status == DocumentStatusEnum[status])

    docs = query.limit(limit).all()
    results = []
    for doc in docs:
        record = (
            db.query(ExtractedRecord)
            .filter(ExtractedRecord.document_id == doc.id)
            .first()
        )
        validations = (
            db.query(ValidationResult)
            .filter(ValidationResult.document_id == doc.id)
            .all()
        )
        failed_rules = sum(1 for v in validations if not v.passed)
        owner_name = None
        if record and isinstance(record.landowner_details, dict):
            owner_name = record.landowner_details.get("name")
        results.append(
            {
                "document_id": str(doc.id),
                "filename": doc.filename,
                "status": doc.status.value,
                "region": doc.region.value if hasattr(doc.region, "value") else doc.region,
                "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
                "overall_confidence": record.overall_confidence if record else None,
                "landowner_name": owner_name,
                "khasra_number": record.khasra_number if record else None,
                "village": record.village if record else None,
                "failed_rules_count": failed_rules,
            }
        )
    return {"documents": results, "total": len(results)}


@app.get("/documents/{document_id}")
def get_document(document_id: str, db: Session = Depends(get_db)):
    """Retrieve a processed document and its extraction/validation results."""
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid document ID format.")

    doc = db.query(Document).filter(Document.id == doc_uuid).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    record = (
        db.query(ExtractedRecord)
        .filter(ExtractedRecord.document_id == doc_uuid)
        .first()
    )
    validations = (
        db.query(ValidationResult)
        .filter(ValidationResult.document_id == doc_uuid)
        .all()
    )
    latest_task = (
        db.query(VerificationTask)
        .filter(VerificationTask.document_id == doc_uuid)
        .order_by(VerificationTask.resolved_at.desc())
        .first()
    )

    extracted_dict = _build_extracted_dict(record) if record else None
    fields = []
    if extracted_dict:
        _, fields, _, _ = run_all_validations(db, str(doc_uuid), extracted_dict)

    return {
        "document_id": str(doc.id),
        "filename": doc.filename,
        "status": doc.status.value,
        "region": doc.region.value if hasattr(doc.region, "value") else doc.region,
        "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
        "extracted_data": extracted_dict,
        "fields": fields,
        "validation_flags": [
            {"rule_name": v.rule_name, "passed": v.passed, "detail": v.detail}
            for v in validations
        ],
        "overall_confidence": record.overall_confidence if record else None,
        "verification": {
            "resolved": latest_task.resolved,
            "resolved_at": latest_task.resolved_at.isoformat() if latest_task.resolved_at else None,
            "corrected_data": latest_task.corrected_data,
        }
        if latest_task
        else None,
    }


@app.get("/documents/{document_id}/image")
def get_document_image(document_id: str, db: Session = Depends(get_db)):
    """Serve the original uploaded document image or PDF for side-by-side verification."""
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid document ID format.")

    doc = db.query(Document).filter(Document.id == doc_uuid).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    img_path = Path(doc.image_path)
    if not img_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded document file not found on disk.")

    return FileResponse(path=str(img_path), filename=doc.filename)


@app.post("/documents/{document_id}/verify")
@app.post("/documents/{document_id}/commit")
def verify_and_commit_document(
    document_id: str,
    payload: CommitRequest,
    db: Session = Depends(get_db),
):
    """
    Human-in-the-loop verification & correction submission endpoint (Member 5).

    Applies human corrections to the extracted record, records CorrectionExample
    entries for the in-context few-shot feedback loop, re-runs cadastral validations,
    and transitions the document status to 'verified' or 'committed'.
    """
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid document ID format.")

    doc = db.query(Document).filter(Document.id == doc_uuid).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    record = (
        db.query(ExtractedRecord)
        .filter(ExtractedRecord.document_id == doc_uuid)
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="Extracted record not found for document.")

    extracted_dict = _build_extracted_dict(record)
    corrections = payload.corrections or {}
    ocr_snippets = payload.ocr_snippets or {}
    region_str = doc.region.value if hasattr(doc.region, "value") else str(doc.region)

    feedback_entries = []
    flagged_fields_snapshot = []

    for field_path, new_val in corrections.items():
        old_val = _get_nested_field(extracted_dict, field_path)
        old_str = "" if old_val is None else str(old_val)
        new_str = "" if new_val is None else str(new_val)

        if old_str != new_str:
            _set_nested_field(extracted_dict, field_path, new_val)
            flagged_fields_snapshot.append(field_path)

            # Record correction example for in-context few-shot learning loop
            example = CorrectionExample(
                id=uuid.uuid4(),
                region=region_str,
                field_name=field_path,
                ocr_snippet=ocr_snippets.get(field_path, old_str or "N/A"),
                wrong_value=old_str or "N/A",
                corrected_value=new_str,
            )
            db.add(example)
            feedback_entries.append(
                {
                    "field_name": field_path,
                    "wrong_value": old_str or "N/A",
                    "corrected_value": new_str,
                }
            )

    # Persist updated fields back to ExtractedRecord
    record.landowner_details = extracted_dict.get("landowner_details")
    record.khasra_number = extracted_dict.get("khasra_number")
    record.khata_number = extracted_dict.get("khata_number")
    record.khatauni_number = extracted_dict.get("khatauni_number")
    record.survey_number = extracted_dict.get("survey_number")
    record.village = extracted_dict.get("village")
    record.tehsil = extracted_dict.get("tehsil")
    record.district = extracted_dict.get("district")
    record.plot_area = extracted_dict.get("plot_area")
    record.ownership_details = extracted_dict.get("ownership_details")

    # Mark corrected fields as high confidence (1.0) since human verified
    confs = dict(record.field_confidences or {})
    for field_path in corrections.keys():
        top_key = field_path.split(".")[0]
        confs[top_key] = 1.0
    record.field_confidences = confs

    # Re-run validation engine on updated record
    validation_flags, fields, _, overall_confidence = run_all_validations(
        db, str(doc_uuid), {**extracted_dict, "field_confidences": confs}
    )
    record.overall_confidence = overall_confidence

    # Replace old ValidationResult rows with fresh results
    db.query(ValidationResult).filter(ValidationResult.document_id == doc_uuid).delete()
    for flag in validation_flags:
        db.add(
            ValidationResult(
                id=uuid.uuid4(),
                document_id=doc_uuid,
                rule_name=flag["rule_name"],
                passed=flag["passed"],
                detail=flag.get("detail"),
            )
        )

    # Record VerificationTask
    task = VerificationTask(
        id=uuid.uuid4(),
        document_id=doc_uuid,
        flagged_fields=flagged_fields_snapshot,
        corrected_data={
            "corrections": corrections,
            "reviewer_notes": payload.reviewer_notes,
        },
        resolved=True,
        resolved_at=datetime.now(timezone.utc),
    )
    db.add(task)

    doc.status = (
        DocumentStatusEnum.committed
        if payload.mark_committed
        else DocumentStatusEnum.verified
    )
    db.commit()

    return {
        "document_id": str(doc.id),
        "filename": doc.filename,
        "status": doc.status.value,
        "region": region_str,
        "extracted_data": extracted_dict,
        "validation_flags": validation_flags,
        "fields": fields,
        "overall_confidence": overall_confidence,
        "corrections_recorded": len(feedback_entries),
        "feedback_entries": feedback_entries,
        "resolved_at": task.resolved_at.isoformat(),
    }


@app.get("/corrections")
def list_corrections(
    region: Optional[str] = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Retrieve recent human correction examples used for few-shot AI feedback."""
    query = db.query(CorrectionExample).order_by(CorrectionExample.created_at.desc())
    if region:
        query = query.filter(CorrectionExample.region == region)
    items = query.limit(limit).all()
    return {
        "corrections": [
            {
                "id": str(c.id),
                "region": c.region,
                "field_name": c.field_name,
                "ocr_snippet": c.ocr_snippet,
                "wrong_value": c.wrong_value,
                "corrected_value": c.corrected_value,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in items
        ],
        "total": len(items),
    }
