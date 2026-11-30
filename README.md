# CAPSTONE-PROJECT
## Intelligent Land Record Digitization and Validation System (Bhu Khata / भू खाता)

[![Backend CI](https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System/actions/workflows/backend-ci.yml)
[![Frontend CI](https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System/actions/workflows/frontend-ci.yml)
[![Docker Build & Publish](https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System/actions/workflows/docker-build.yml/badge.svg)](https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System/actions/workflows/docker-build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

---

## 📌 Project Overview & Problem Statement

**Problem Statement 26018**: *Intelligent Land Record Digitization and Validation System*  
**Organization**: Ministry of Rural Development, Department of Land Resources (DoLR)

Across India, hundreds of millions of legacy land records—such as **Jamabandi**, **Record of Rights (RoR)**, **7/12 extracts**, and **Patta/Chitta**—remain trapped in scanned or physical paper formats in diverse regional scripts and non-standard tabular layouts. Manual digitization is slow, labor-intensive, and prone to severe typographical errors, directly hindering the Digital India Land Records Modernization Programme (**DILRMP**).

**Bhu Khata** is an enterprise-grade AI-powered digitization and verification platform. It ingests scanned land record documents (multi-page PDFs, high-resolution JPGs, PNGs), extracts complex tabular and narrative cadastral entities via Vision-Language Models (VLMs), applies automated mathematical and cadastral cross-validation rules, and routes uncertain records to a human-in-the-loop verification dashboard. Crucially, human corrections are fed into an in-context few-shot feedback loop to continuously improve future extractions without model re-training.

---

## 🚀 Key Features

- **Multilingual Cadastral Extraction**: Ingests regional and English revenue documents with automated script normalization.
- **Dual AI Provider Architecture**:
  - **Local Development**: Privacy-preserving on-premise vision inference via **Ollama** running `qwen2.5vl:7b`.
  - **Cloud Production**: High-throughput inference via **Google Gemini** (`gemini-2.5-flash`).
- **Automated Cadastral Business Validation**:
  - *Required Fields*: Validates landowner identity, Khasra/Khata/Survey numbers, area, and administrative hierarchy (village, tehsil, district).
  - *Area Aggregation Arithmetic*: Cross-checks parcel sub-plot totals against stated aggregates across traditional units (Kanal-Marla, Bigha-Biswa, Acres, Hectares).
  - *Fractional Ownership Validation*: Validates co-owner shares without breaking unpartitioned ancestral holdings.
  - *Cadastral Duplicate Detection*: Identifies existing cadastral records to prevent duplicate title issuance.
- **Human-in-the-Loop Verification**: Discrepancies and low-confidence fields (<0.65 threshold) are flagged for human review.
- **Self-Improving In-Context Feedback Loop**: Stores verified human corrections and dynamically seeds them into subsequent prompts.
- **Interactive Analytics Dashboard**: Real-time throughput metrics, confidence scoring, processing pipeline statuses, and geospatial search.

---

## 🛠️ Technology Stack

| Domain | Technologies |
| :--- | :--- |
| **Backend API** | Python 3.10+, FastAPI, Uvicorn, SQLAlchemy ORM, Pydantic v2 |
| **Database** | SQLite (persistent volume mapped) with migration safety |
| **Frontend UI** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Leaflet |
| **AI / OCR Engines** | Qwen 2.5 VL (via Ollama), Google Gemini API (gemini-2.5-flash) |
| **Containerization** | Docker, Multi-Stage Builds, Nginx Alpine, Docker Compose |
| **CI / CD** | GitHub Actions, GitHub Container Registry (GHCR) |
| **Cloud Infrastructure** | Linux VPS, Caddy Reverse Proxy, Automated Let's Encrypt SSL |

---

## 📐 System Architecture

```mermaid
flowchart TD
    subgraph Client ["Client Layer"]
        Browser["User Browser"]
    end

    subgraph ReverseProxy ["Edge & Reverse Proxy"]
        Caddy["Caddy Server (SSL / Reverse Proxy)"]
    end

    subgraph DockerServices ["Docker Compose Services"]
        Frontend["Frontend Container (Nginx Alpine) :80"]
        Backend["Backend Container (FastAPI + Uvicorn) :8000"]
        
        subgraph Storage ["Persistent Volumes"]
            DBVolume[("bhulekh_data (/app/data/bhulekh.db)")]
            UploadsVolume[("bhulekh_uploads (/app/uploaded_images)")]
        end
    end

    subgraph AIProviders ["AI Providers"]
        Ollama["Local Ollama Service (Qwen 2.5 VL) :11434"]
        Gemini["Google Gemini API (Cloud)"]
    end

    Browser -->|HTTPS :443| Caddy
    Caddy -->|/api/* & /docs| Backend
    Caddy -->|/*| Frontend
    Frontend -->|API Requests| Backend
    Backend --> DBVolume
    Backend --> UploadsVolume
    Backend -.->|Local Dev| Ollama
    Backend -.->|Cloud Prod| Gemini
```

---

## 💻 Local Development Setup

### Prerequisites
- **Git**
- **Node.js** (v20+ or v26 LTS) and **npm**
- **Python** 3.10+
- *(Optional for local AI)* **Ollama** installed with `ollama run qwen2.5vl:7b`

### 1. Automated Windows Launcher
For Windows users, execute the pre-configured startup script:
```powershell
.\start.bat
```
This script automatically verifies Ollama, activates the Python environment, launches FastAPI on port 8000, starts Vite on port 5173, and launches the browser portal.

### 2. Manual Step-by-Step Setup

#### Backend:
```bash
# Navigate to backend
cd Backend

# Create and activate virtual environment
python -m venv myenv
# Windows:
.\myenv\Scripts\activate
# Linux/macOS:
source myenv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env
# Edit .env with your AI provider and keys

# Start FastAPI server
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

#### Frontend:
```bash
# Navigate to frontend
cd Frontend/bhulekh-frontend

# Install dependencies
npm ci

# Configure environment variables
cp .env.example .env
# Defaults to VITE_API_BASE_URL=http://localhost:8000

# Start Vite development server
npm run dev
```

The application is now live at `http://localhost:5173` with API documentation at `http://localhost:8000/docs`.

---

## 🐳 Docker Setup

Run the full production-grade stack locally using Docker Compose:

```bash
# 1. Clone repository
git clone https://github.com/GODLharish/CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System.git
cd CAPSTONE-PROJECT----Intelligent-Land-Record-Digitization-and-Validation-System

# 2. Configure environment
cp .env.example .env

# 3. Build and launch services
docker compose up -d --build

# 4. Check service status
docker compose ps
docker compose logs -f
```

- **Frontend**: `http://localhost:80`
- **Backend API**: `http://localhost:8000`
- **Health Check**: `http://localhost:8000/health`

---

## 🔄 CI/CD Pipeline Architecture

This repository uses GitHub Actions for end-to-end automated testing, building, and deployment:

1. **Backend CI (`.github/workflows/backend-ci.yml`)**:
   - Executes on pull requests and pushes to `main`.
   - Lints Python code, validates syntax, verifies all dependencies, and runs backend test suites.
   - Validates FastAPI application startup and endpoint health.
2. **Frontend CI (`.github/workflows/frontend-ci.yml`)**:
   - Executes on pull requests and pushes to `main`.
   - Runs `npm ci`, code style checks (`oxlint`), TypeScript type checking (`tsc -b`), and production Vite build.
3. **Docker Build & Registry (`.github/workflows/docker-build.yml`)**:
   - Validates multi-stage Docker builds for backend and frontend.
   - Validates `docker-compose.yml` integrity.
   - Publishes production images to **GitHub Container Registry (GHCR)** tagged with commit SHA and `latest` on pushes to `main`.
4. **Automated Deployment (`.github/workflows/deploy.yml`)**:
   - Triggers post-CI on `main` branch.
   - Securely SSHs into the production VPS, updates images from GHCR, performs zero-downtime rolling restart, and runs automated health checks.

---

## ☁️ Cloud Deployment Instructions

For complete cloud setup instructions (VPS provisioning, Caddy HTTPS reverse proxy configuration, GitHub Actions deployment secrets, automated backups, and rollback procedures), refer to our comprehensive guides:
- [📖 Deployment Guide (DEPLOYMENT_GUIDE.md)](./DEPLOYMENT_GUIDE.md)
- [🐳 Docker Guide (DOCKER_GUIDE.md)](./DOCKER_GUIDE.md)
- [🔁 CI/CD Guide (CI_CD_GUIDE.md)](./CI_CD_GUIDE.md)

---

## 👥 Contributors

- **Harish Kumar** ([@GODLharish](https://github.com/GODLharish)) — *Lead Developer, Cloud Architect & Extraction Review / Human Verification (Member 5)*
  - **System Architecture & AI Extraction Pipeline**: Built the FastAPI backend (`Backend/main.py`), SQLAlchemy ORM & Pydantic v2 schemas, dual VLM provider integration (local Ollama `qwen2.5vl:7b` & Google Gemini `gemini-2.5-flash`), rate limiter, and SQLite persistence
  - **DevOps, Docker & CI/CD**: Authored multi-stage `Dockerfile`s, `docker-compose.yml`, GitHub Actions workflows (Backend CI, Frontend CI, Docker GHCR publish, automated VPS deployment), and Caddy HTTPS reverse-proxy deployment guides
  - **Extraction Review & Human Verification (Member 5)**: Built `ExtractionReviewView.tsx` and review components (`EditableFieldCard`, `ValidationWarningsPanel`, `CorrectionFeedbackPanel`), editable cadastral fields, uncertain-field highlighting, validation warning display, review queue (`GET /documents`), verification submission (`POST /documents/{id}/verify`), and the correction-feedback workflow (`GET /corrections`)
- **Dhanush** ([@Dhanush5023](https://github.com/Dhanush5023)) — *Cadastral Validation Engine & Test Suite (Member 3)*
- **Gnaneswar Raju** ([@Gnaneswar10](https://github.com/Gnaneswar10)) — *Frontend Upload & Processing UI (Member 4)*
- **Ministry of Rural Development, Department of Land Resources (DoLR)** — *Smart India Hackathon 2026 Problem Statement 26018*
