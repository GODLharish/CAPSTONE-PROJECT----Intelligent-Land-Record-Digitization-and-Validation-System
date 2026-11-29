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

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from ai_service import extract_document_data
from database import get_db, init_db
from models import Document, DocumentStatusEnum, ExtractedRecord, RegionEnum, ValidationResult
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

    return {
        "document_id": str(doc.id),
        "filename": doc.filename,
        "status": doc.status.value,
        "region": doc.region.value if hasattr(doc.region, "value") else doc.region,
        "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
        "extracted_data": {
            "landowner_details": record.landowner_details,
            "khasra_number": record.khasra_number,
            "khata_number": record.khata_number,
            "khatauni_number": record.khatauni_number,
            "survey_number": record.survey_number,
            "village": record.village,
            "tehsil": record.tehsil,
            "district": record.district,
            "plot_area": record.plot_area,
            "ownership_details": record.ownership_details,
            "field_confidences": record.field_confidences,
        }
        if record
        else None,
        "validation_flags": [
            {"rule_name": v.rule_name, "passed": v.passed, "detail": v.detail}
            for v in validations
        ],
        "overall_confidence": record.overall_confidence if record else None,
    }
