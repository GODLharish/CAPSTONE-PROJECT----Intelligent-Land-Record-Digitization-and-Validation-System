# ☁️ Cloud Deployment Guide — Bhu Khata (BhuL)

This guide covers deploying **Bhu Khata** on any Docker-compatible Linux VPS (Ubuntu 22.04/24.04 LTS, Debian 12, Hetzner, DigitalOcean, AWS EC2, Azure VM) with **Caddy** for automatic HTTPS/TLS and **Docker Compose**.

---

## 🏗️ Cloud Architecture

```
Internet (HTTPS :443 / HTTP :80)
       │
       ▼
┌─────────────────────────────────────────┐
│  Caddy Reverse Proxy (caddy:2-alpine)   │
│  • Automatic Let's Encrypt SSL          │
│  • /api/*, /docs*, /uploaded_images/*   │──► backend:8000 (FastAPI)
│  • /* (SPA static & assets)             │──► frontend:80  (Nginx)
└─────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────┐
│  Persistent Docker Volumes              │
│  • bhukhata_prod_db       (/app/data)   │
│  • bhukhata_prod_uploads  (/app/uploads)│
└─────────────────────────────────────────┘
```

---

## 🖥️ Linux VPS Provisioning (Ubuntu 24.04 LTS)

Run these commands on your fresh Linux server as `root` or a `sudo` user:

### 1. Install Docker & Docker Compose Plugin
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg ufw
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
```

### 2. Configure Firewall (UFW)
Expose **only** SSH (`22`), HTTP (`80`), and HTTPS (`443`). Never expose port `8000` or `11434` publicly:
```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status
```

### 3. Prepare Application Directory
```bash
sudo mkdir -p /opt/bhukhata/backups
sudo chown -R $USER:$USER /opt/bhukhata
```

### 4. DNS Configuration
Create an **A record** at your domain registrar pointing `yourdomain.com` to your VPS public IPv4 address. Caddy will automatically provision and renew a Let's Encrypt TLS certificate once DNS resolves.

---

## 💾 Backup & Recovery

### Automated Backups (Linux Cron)
Copy `scripts/backup.sh` to `/opt/bhukhata/backup.sh` and make it executable:
```bash
chmod +x /opt/bhukhata/backup.sh
```
Schedule daily backups at 2:00 AM via `crontab -e`:
```cron
0 2 * * * /opt/bhukhata/backup.sh >> /opt/bhukhata/backups/backup.log 2>&1
```

### Local Windows Backups (PowerShell)
```powershell
.\scripts\backup.ps1
```

### Restore from Backup (Linux)
```bash
cd /opt/bhukhata
docker compose stop backend

# Extract backup archive
mkdir -p /tmp/restore
tar -xzf /opt/bhukhata/backups/bhukhata_backup_YYYYMMDD_HHMMSS.tar.gz -C /tmp/restore

# Restore SQLite DB and uploaded images into running/temporary container volumes
docker cp /tmp/restore/bhulekh.db bhukhata-backend-prod:/app/data/bhulekh.db
docker cp /tmp/restore/uploaded_images/. bhukhata-backend-prod:/app/uploaded_images/

rm -rf /tmp/restore
docker compose start backend
curl -f http://127.0.0.1:8000/health
```
