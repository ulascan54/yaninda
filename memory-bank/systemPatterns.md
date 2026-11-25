# Sistem Desenleri ve Mimari

## Genel yapı
```
yaninda/
├── apps/
│   ├── mobile/   Expo SDK 58 + expo-router + BNA UI (TypeScript)
│   └── api/      FastAPI + SQLAlchemy 2 + psycopg 3 (Python 3.12, uv)
├── assets/brand/ Orijinal referans logo (değiştirilmez)
├── docs/         Ek dokümantasyon (backend adresi, platform notları)
└── memory-bank/  Proje hafızası
```
- JS workspace aracı yok: şu an tek JS paketi var; gereksiz karmaşıklık eklenmedi.
- Mobil ↔ API: HTTP/JSON. Mobil, API adresini `EXPO_PUBLIC_API_URL` ile alır.
- PostgreSQL: Homebrew'da hâlihazırda çalışan servis kullanılır (Docker gerekmiyor).

## Backend desenleri
- `app/core/config.py`: pydantic-settings ile tek `Settings` nesnesi (`.env`'den okur).
- `app/db/session.py`: SQLAlchemy engine/sessionmaker; `get_db` bağımlılığı.
- `app/api/routes/*`: router başına dosya; `app/main.py` uygulama fabrikası (`create_app`).
- Sağlık: `GET /health` (canlılık, DB'ye dokunmaz) ve `GET /health/db` (DB'ye `SELECT 1`, 503 döner).
- Testler: pytest + FastAPI TestClient; DB testleri gerçek PostgreSQL'e bağlanır, yoksa atlanır (skip).
- Göçler (Alembic) ilk modelle birlikte (Aşama 1: kimlik doğrulama) eklenecek.

## Mobil desenleri
- Tema değerleri tek yerde: `theme/colors.ts` (BNA UI) + `theme/tokens.ts` (yazı, boşluk, köşe).
- Yazı tipi: platform sistem fontu (SF Pro / Roboto) — Türkçe tam destek, Dynamic Type uyumu, ek indirme yok.
- Açık tema öncelikli; koyu tema sonraki aşamalarda değerlendirilecek.

## Planlanan alan modeli (henüz uygulanmadı)
- `users` (rol: elder | family), `care_links` (aile↔yakın, rıza durumu: pending/accepted/revoked)
- `reminder_rules` (tür, saat, tekrar kuralı, IANA saat dilimi, onay bekleme süresi, aktiflik)
- `reminder_occurrences` (rule_id + yerel tarih **benzersiz**; planned_at UTC; durum:
  scheduled → acknowledged | missed; acknowledged_at, late flag) — oluşum başına idempotent.
- `notification_attempts` (kanal, sağlayıcı yanıtı, ticket/receipt; teslim ≠ onay)
- `device_tokens` (push token, platform, son görülme)
- Onay ↔ zaman aşımı yarışı: tek satır `UPDATE ... WHERE status='scheduled'` (koşullu güncelleme) ile çözülür;
  aile bildirimi `missed` geçişine bağlı olduğundan bir kez üretilir.

## Bildirim stratejisi (karar taslağı)
- Yaşlı bireyin hatırlatmaları: cihazda **yerel bildirim** (expo-notifications, ağ gerektirmez).
  Backend'den gelen kurallar cihazda belirli bir ufuk (ör. 7 gün) için planlanır.
- Aileye gecikme bildirimi: **backend zamanlayıcısı + uzak push** (Expo Push Service → APNs/FCM).
- Expo Go uzak push'u desteklemez (SDK 53+) → push aşamasında **development build** gerekir.
