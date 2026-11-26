# 🔁 CI/CD Guide — Bhu Khata (BhuL)

This repository uses **GitHub Actions** for Continuous Integration (CI), container image publishing to **GitHub Container Registry (GHCR)**, and Continuous Deployment (CD) to a Linux VPS.

---

## 📋 Workflow Overview

| Workflow File | Trigger | Purpose |
| :--- | :--- | :--- |
| `.github/workflows/backend-ci.yml` | Push / PR to `main` (`Backend/**`) | Python syntax check, `pytest` suite, FastAPI app import validation |
| `.github/workflows/frontend-ci.yml` | Push / PR to `main` (`Frontend/**`) | `npm ci`, `oxlint`, `tsc -b`, `vite build` |
| `.github/workflows/docker-build.yml` | Push / PR to `main` | Validates `docker-compose.yml`, builds Backend & Frontend images, pushes to GHCR on `main` |
| `.github/workflows/deploy.yml` | After `Docker Build & Registry` succeeds on `main` | SSHs into VPS, pulls GHCR images, restarts stack, verifies `/health`, rolls back on failure |

---

## 🔐 Required GitHub Repository Secrets

Navigate to **GitHub Repository → Settings → Secrets and variables → Actions → New repository secret** and configure:

| Secret Name | Required | Description | Example |
| :--- | :--- | :--- | :--- |
| `DEPLOY_HOST` | Yes | Public IP address or hostname of your Linux VPS | `203.0.113.42` |
| `DEPLOY_USER` | Yes | SSH user on the VPS with Docker permissions | `ubuntu` or `deploy` |
| `DEPLOY_SSH_KEY` | Yes | Private SSH key (`id_ed25519` or `id_rsa`) matching `~/.ssh/authorized_keys` on VPS | `-----BEGIN OPENSSH PRIVATE KEY-----...` |
| `DEPLOY_PORT` | No | SSH port (defaults to `22`) | `22` |
| `APP_DIR` | No | Target directory on VPS (defaults to `/opt/bhukhata`) | `/opt/bhukhata` |
| `GEMINI_API_KEY` | Yes (Cloud) | Google Gemini API key for cloud extraction | `AIzaSy...` |
| `DOMAIN_NAME` | Recommended | Public domain pointed at your VPS for automatic HTTPS | `bhukhata.example.com` |

> [!NOTE]
> `GITHUB_TOKEN` is automatically provided by GitHub Actions with `packages: write` permission in `docker-build.yml` to publish images to `ghcr.io/godlharish/bhukhata-backend` and `ghcr.io/godlharish/bhukhata-frontend`.

---

## 🔄 Rollback Strategy

If a deployment fails the post-deployment health check, `deploy.yml` attempts an automatic rollback. You can also roll back manually on the VPS to any previous commit SHA tag published in GHCR:

```bash
# On the VPS inside /opt/bhukhata
cd /opt/bhukhata

# 1. Identify the previous working commit SHA tag from GitHub Packages (GHCR)
export PREV_TAG="sha-abc1234"

# 2. Pull the previous known-good images
docker pull ghcr.io/godlharish/bhukhata-backend:${PREV_TAG}
docker pull ghcr.io/godlharish/bhukhata-frontend:${PREV_TAG}

# 3. Retag as latest locally and restart
docker tag ghcr.io/godlharish/bhukhata-backend:${PREV_TAG} ghcr.io/godlharish/bhukhata-backend:latest
docker tag ghcr.io/godlharish/bhukhata-frontend:${PREV_TAG} ghcr.io/godlharish/bhukhata-frontend:latest
docker compose up -d --remove-orphans

# 4. Verify health
curl -f http://127.0.0.1:8000/health
```
