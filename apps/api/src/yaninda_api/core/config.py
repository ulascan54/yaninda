from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Uygulama ayarları. Değerler ortam değişkenlerinden veya `.env` dosyasından okunur."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Yanında API"
    environment: str = "development"
    # SQLAlchemy biçimi: postgresql+psycopg://kullanici:parola@sunucu:port/veritabani
    database_url: str = "postgresql+psycopg://yaninda:yaninda_dev@localhost:5432/yaninda"
    # Veritabanına bağlanırken en fazla kaç saniye beklenecek
    database_connect_timeout: int = 3


@lru_cache
def get_settings() -> Settings:
    return Settings()
