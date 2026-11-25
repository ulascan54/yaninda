# Yanında — sık kullanılan geliştirme komutları (macOS)
API_PORT ?= 8100

.PHONY: help setup db-setup migrate api worker mobile ios test lint check

help:
	@echo "make setup     Bağımlılıkları kur (api + mobile)"
	@echo "make db-setup  Yerel PostgreSQL rolü ve veritabanlarını oluştur"
	@echo "make migrate   Veritabanını en güncel göçe yükselt (alembic upgrade head)"
	@echo "make api       FastAPI geliştirme sunucusunu başlat (0.0.0.0:$(API_PORT))"
	@echo "make worker    Zamanlayıcıyı başlat (kaçırılan hatırlatmalar, aileye bildirim)"
	@echo "make mobile    Expo geliştirme sunucusunu başlat"
	@echo "make ios       Expo'yu başlatıp iOS simülatöründe aç"
	@echo "make test      Backend testlerini çalıştır"
	@echo "make lint      Tüm lint ve tip kontrollerini çalıştır"

setup:
	cd apps/api && uv sync
	cd apps/mobile && npm install
	./scripts/ensure_api_env.sh

db-setup:
	./scripts/db_setup.sh

migrate:
	cd apps/api && uv run alembic upgrade head

api: migrate
	cd apps/api && uv run fastapi dev src/yaninda_api/main.py --host 0.0.0.0 --port $(API_PORT)

worker: migrate
	cd apps/api && uv run python -m yaninda_api.worker

mobile:
	cd apps/mobile && npx expo start

ios:
	cd apps/mobile && npx expo start --ios

test:
	cd apps/api && uv run pytest

lint:
	cd apps/api && uv run ruff check . && uv run ruff format --check .
	cd apps/mobile && npx tsc --noEmit && npx expo lint

check: lint test
