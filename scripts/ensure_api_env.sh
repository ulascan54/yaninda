#!/usr/bin/env bash
# apps/api/.env yoksa .env.example'dan oluşturur ve JWT_SECRET boşsa rastgele bir anahtar üretir.
# Mevcut değerlere dokunmaz.
set -euo pipefail
cd "$(dirname "$0")/../apps/api"

[ -f .env ] || cp .env.example .env

if ! grep -Eq '^JWT_SECRET=.{32,}' .env; then
  secret="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
  grep -v '^JWT_SECRET=' .env > .env.tmp || true
  echo "JWT_SECRET=${secret}" >> .env.tmp
  mv .env.tmp .env
  echo "✓ apps/api/.env içine yeni JWT_SECRET yazıldı"
fi
