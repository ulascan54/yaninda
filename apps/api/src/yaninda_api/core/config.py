from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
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

    # --- Kimlik doğrulama ---
    # Access token imzalama anahtarı. Zorunludur; en az 32 karakter.
    # Üretmek için: python3 -c "import secrets; print(secrets.token_urlsafe(48))"
    jwt_secret: SecretStr = Field(min_length=32)
    access_token_minutes: int = 15
    # Aile bireyleri 30 gün kullanılmazsa yeniden giriş yapar.
    refresh_token_days_family: int = 30
    # Yaşlı bireyin parolası yok; yeniden giriş yeni davet kodu gerektirir. Bu yüzden oturum
    # daha uzun tutulur ve her kullanımda yenilenir (uygulama açıldıkça süre uzar).
    refresh_token_days_elder: int = 180
    invite_code_hours: int = 48

    # --- Worker ve push bildirimleri ---
    # Worker döngüsü aralığı (saniye)
    worker_interval_seconds: int = 30
    # "log": yalnızca log'a yazar (geliştirme); "expo": Expo Push Service'e gönderir
    push_provider: Literal["log", "expo"] = "log"
    # Expo hesabında "Enhanced Security for Push" açıksa gerekir (isteğe bağlı)
    expo_access_token: SecretStr | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # jwt_secret ortamdan gelir
