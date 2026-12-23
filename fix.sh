#!/usr/bin/env bash
set -e

echo "== Mencari pemakaian 'name' =="
grep -rnw "name" src/ || echo "Tidak ditemukan di src/"

echo "== Cek tipe =="
npx tsc --noEmit || true

echo "== Tes bundle =="
npx wrangler deploy --dry-run --outdir=dist

echo "== Jalankan lokal =="
npx wrangler dev
