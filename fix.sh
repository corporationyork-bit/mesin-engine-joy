#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-check}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "== [JOY CORPORATION] Validasi file inti =="
for req_file in "wrangler.toml" "tsconfig.json" "package.json"; do
  if [ ! -f "$req_file" ]; then
    echo "ERROR: File wajib '$req_file' tidak ditemukan." >&2
    exit 1
  fi
done

if [ ! -f "public/js/app.js" ]; then
  echo "PERINGATAN: 'public/js/app.js' tidak ditemukan." >&2
fi

if [ ! -f "index.html" ] && [ ! -f "public/index.html" ]; then
  echo "PERINGATAN: 'index.html' tidak ditemukan di root maupun public/." >&2
fi

echo "== Mencari pemakaian 'name' di src/ & wrangler.toml =="
if [ -d "src" ]; then
  grep -rnw "name" src/ || echo "Tidak ditemukan di src/"
else
  echo "Folder src/ tidak ditemukan."
fi
grep -nE '^[[:space:]]*[Nn]ame[[:space:]]*=' wrangler.toml || true

echo "== Cek tipe TypeScript (strict) =="
npx tsc --noEmit

echo "== Tes bundle (dry-run) =="
rm -rf dist
npx wrangler deploy --dry-run --outdir=dist

if [ "$MODE" = "--dev" ] || [ "$MODE" = "dev" ]; then
  echo "== Jalankan lokal (wrangler dev) =="
  npx wrangler dev
else
  echo "== Selesai (mode check/CI; gunakan './fix.sh --dev' untuk menjalankan wrangler dev) =="
fi
