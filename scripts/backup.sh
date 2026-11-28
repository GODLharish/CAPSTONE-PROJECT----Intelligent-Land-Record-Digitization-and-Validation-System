#!/usr/bin/env bash
# ==============================================================================
# Bhu Khata Automated Production Backup Script
# Backs up SQLite database and uploaded document storage with timestamp
# ==============================================================================

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/bhukhata/backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
ARCHIVE_NAME="bhukhata_backup_${TIMESTAMP}.tar.gz"
RETENTION_DAYS=14

mkdir -p "${BACKUP_DIR}"

echo "[$(date)] Starting Bhu Khata backup..."

# Create temporary directory
TMP_DIR=$(mktemp -d)
trap 'rm -rf "${TMP_DIR}"' EXIT

# Export SQLite database using atomic SQLite .backup command or copying from volume
if docker ps --format '{{.Names}}' | grep -q 'bhukhata-backend'; then
    echo "Dumping database directly from running backend container..."
    docker exec bhukhata-backend sqlite3 /app/data/bhulekh.db ".backup '${TMP_DIR}/bhulekh.db'" 2>/dev/null || \
    docker cp bhukhata-backend:/app/data/bhulekh.db "${TMP_DIR}/bhulekh.db"
    
    echo "Copying uploaded images..."
    docker cp bhukhata-backend:/app/uploaded_images "${TMP_DIR}/uploaded_images"
else
    echo "Using direct volume mount fallback..."
    cp -r /var/lib/docker/volumes/bhukhata_sqlite_data/_data/bhulekh.db "${TMP_DIR}/" 2>/dev/null || true
    cp -r /var/lib/docker/volumes/bhukhata_uploaded_images/_data "${TMP_DIR}/uploaded_images" 2>/dev/null || true
fi

# Package into compressed tarball
tar -czf "${BACKUP_DIR}/${ARCHIVE_NAME}" -C "${TMP_DIR}" .

echo "[$(date)] Backup completed successfully: ${BACKUP_DIR}/${ARCHIVE_NAME}"

# Enforce retention policy: delete backups older than RETENTION_DAYS
echo "Applying retention policy (cleaning archives older than ${RETENTION_DAYS} days)..."
find "${BACKUP_DIR}" -name "bhukhata_backup_*.tar.gz" -type f -mtime +${RETENTION_DAYS} -delete

echo "[$(date)] Backup process complete."
