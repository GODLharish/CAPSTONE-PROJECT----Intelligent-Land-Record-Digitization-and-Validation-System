# 🐳 Docker Guide — Bhu Khata (BhuL)

This guide explains the containerization architecture, multi-stage Dockerfiles, Nginx reverse proxy configuration, persistent volume mapping, and local Docker Compose commands for **Bhu Khata**.

---

## 📦 Container Architecture

| Service | Base Image | Port | Non-Root User | Healthcheck |
| :--- | :--- | :--- | :--- | :--- |
| **backend** | `python:3.10-slim-bookworm` | `8000` | `appuser` (UID `10001`) | `curl -f http://localhost:8000/health` |
| **frontend** | `node:20-alpine` → `nginx:alpine-slim` | `80` | Nginx worker | `wget --spider http://localhost:80/healthz` |

### Why Ollama Is Not Containerized by Default
`qwen2.5vl:7b` requires substantial GPU/VRAM or system RAM (~8–16 GB). Running it inside a default Docker Compose stack would make cloud deployments on standard VPS instances fail due to memory exhaustion. Instead:
- **Local Development**: Connect the backend container to your host's Ollama instance via `OLLAMA_BASE_URL=http://host.docker.internal:11434` (configured via `extra_hosts: host.docker.internal:host-gateway`).
- **Cloud / Production**: Set `AI_PROVIDER=gemini` with `GEMINI_API_KEY` for fast, low-memory cloud inference.

---

## 💾 Persistent Storage Mapping

Both stateful paths in the codebase are mapped to named Docker volumes so data survives container restarts, rebuilds, and image upgrades:

1. **SQLite Database (`bhulekh_data` → `/app/data`)**
   - `Backend/database.py` reads `DATABASE_URL`.
   - In Docker, `DATABASE_URL=sqlite:////app/data/bhulekh.db`.
2. **Uploaded Document Scans (`bhulekh_uploads` → `/app/uploaded_images`)**
   - `Backend/main.py` reads `UPLOAD_DIR`.
   - In Docker, `UPLOAD_DIR=/app/uploaded_images`.

---

## 💻 Local Docker Commands (Windows PowerShell)

### 1. Prepare Environment
```powershell
Copy-Item .env.example .env
# Edit .env and set GEMINI_API_KEY (if using Gemini) or AI_PROVIDER=ollama
```

### 2. Build and Start All Services
```powershell
docker compose up -d --build
```

### 3. Validate Compose Configuration
```powershell
docker compose config
```

### 4. Inspect Logs & Health Status
```powershell
docker compose ps
docker compose logs -f backend
docker compose logs -f frontend
```

### 5. Verify Endpoints
```powershell
Invoke-RestMethod http://localhost:8000/health
Invoke-WebRequest http://localhost:80/healthz
```

### 6. Stop Services (Preserving Volumes)
```powershell
docker compose down
```

> [!WARNING]
> Never run `docker compose down -v` in production, as `-v` deletes the `bhulekh_data` and `bhulekh_uploads` volumes.
