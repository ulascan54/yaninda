#!/usr/bin/env bash
# Yerel geliştirme için PostgreSQL rolünü ve veritabanlarını oluşturur. Tekrar çalıştırmak güvenlidir.
# Değerler apps/api/.env.example ile aynıdır; yalnızca yerel geliştirme içindir.
set -euo pipefail

ROLE="${YANINDA_DB_ROLE:-yaninda}"
PASSWORD="${YANINDA_DB_PASSWORD:-yaninda_dev}"

if ! pg_isready -q; then
  echo "PostgreSQL çalışmıyor. Başlatmak için: brew services start postgresql@14" >&2
  exit 1
fi

psql -d postgres -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${ROLE}') THEN
    CREATE ROLE ${ROLE} LOGIN PASSWORD '${PASSWORD}';
  END IF;
END \$\$;
SQL

for db in yaninda yaninda_test; do
  if psql -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '${db}'" | grep -q 1; then
    echo "✓ ${db} zaten var"
  else
    createdb -O "${ROLE}" "${db}"
    echo "✓ ${db} oluşturuldu"
  fi
done
