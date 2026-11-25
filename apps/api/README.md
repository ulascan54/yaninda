# Yanında API

FastAPI tabanlı backend. Kurulum ve çalıştırma adımları için kök dizindeki `README.md` dosyasına bakın.

```bash
uv sync                                   # bağımlılıkları kur
uv run fastapi dev src/yaninda_api/main.py --host 0.0.0.0 --port 8100   # geliştirme sunucusu
uv run pytest                             # testler
uv run ruff check . && uv run ruff format --check .   # lint / format
```
