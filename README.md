# Yanında

> Sevdiklerin için, her gün yanında.

Yaşlı bireylerin günlük rutinlerini (yemek, ilaç, uyku) takip etmelerini ve ailelerinin onay
durumlarından haberdar olmalarını sağlayan mobil uygulama.

**Durum:** Aşama 0 — ortam ve proje kurulumu. Ürün özellikleri henüz geliştirilmedi.
Aşama planı: [`memory-bank/progress.md`](memory-bank/progress.md).

## Proje yapısı

```
apps/mobile/   Expo SDK 58 · React Native 0.88 · expo-router · BNA UI (TypeScript)
apps/api/      FastAPI · SQLAlchemy 2 · psycopg 3 · Python 3.12 (uv ile)
assets/brand/  Orijinal referans logo (değiştirilmez)
docs/          Ek dokümantasyon
scripts/       Yardımcı betikler (veritabanı kurulumu, marka varlıkları)
memory-bank/   Proje hafızası (mimari, kararlar, ilerleme)
```

## Gereksinimler (macOS)

| Araç | Sürüm | Kontrol | Kurulum |
| --- | --- | --- | --- |
| Node.js | 22.13+ (veya 24.3+) | `node -v` | `brew install node@22` |
| npm | 10+ | `npm -v` | Node ile gelir |
| uv | 0.12+ | `uv --version` | `brew install uv` |
| Python | 3.12 | `uv python list` | uv otomatik indirir |
| PostgreSQL | 14+ | `psql --version` | `brew install postgresql@14` |
| Xcode | 26+ | `xcodebuild -version` | App Store |
| Xcode Command Line Tools | — | `xcode-select -p` | `xcode-select --install` |
| iOS Simülatörü | iOS 17+ | `xcrun simctl list devices` | Xcode → Settings → Components |
| Expo Go (telefon) | SDK 58 | — | App Store / Google Play |

Docker **gerekmez**: PostgreSQL doğrudan Homebrew servisi olarak çalışır.

## İlk kurulum

```bash
# 1. PostgreSQL servisini başlat (zaten çalışıyorsa atlanabilir)
brew services start postgresql@14

# 2. Geliştirme rolü ve veritabanlarını oluştur (yaninda, yaninda_test)
make db-setup

# 3. Bağımlılıkları kur ve apps/api/.env dosyasını oluştur
make setup
```

İsteğe bağlı: mobil uygulamanın backend adresini elle ayarlamak için
`cp apps/mobile/.env.example apps/mobile/.env` — ayrıntılar: [`docs/backend-adresi.md`](docs/backend-adresi.md).

## Servisleri başlatma

İki ayrı terminal sekmesinde:

```bash
make api      # FastAPI → http://localhost:8100  (API belgeleri: /docs)
```

```bash
make ios      # Metro'yu başlatır ve iOS simülatöründe Expo Go ile açar
```

Fiziksel telefon için `make mobile` çalıştırın, terminaldeki QR kodu iPhone kamerasıyla (Android'de
Expo Go içinden) okutun. Telefon ve Mac aynı Wi‑Fi ağında olmalı.

Karşılama ekranındaki kart “Sunucu ve veritabanı çalışıyor” gösteriyorsa kurulum tamamdır.

## Servisleri durdurma

- API ve Metro: çalıştıkları terminalde `Ctrl + C`
- PostgreSQL (isteğe bağlı): `brew services stop postgresql@14`
- Simülatör: `xcrun simctl shutdown all`

## Kontroller

```bash
make test     # backend testleri (pytest; DB testi test veritabanı yoksa atlanır)
make lint     # ruff + TypeScript + ESLint
make check    # hepsi
```

Elle sağlık kontrolü:

```bash
curl http://localhost:8100/health      # {"status":"ok"}
curl http://localhost:8100/health/db   # {"status":"ok","database":"ok"}  (DB yoksa 503)
```

## Sorun giderme

| Belirti | Olası neden / çözüm |
| --- | --- |
| `address already in use` (8100) | `lsof -nP -iTCP:8100 -sTCP:LISTEN` ile süreci bulun; başka port: `make api API_PORT=8200` ve `EXPO_PUBLIC_API_URL`'i güncelleyin |
| `/health/db` 503 döner | `pg_isready`; çalışmıyorsa `brew services start postgresql@14`; rol/DB yoksa `make db-setup`; `apps/api/.env` içindeki `DATABASE_URL`'i kontrol edin |
| Uygulamada “Sunucuya ulaşılamıyor” | API çalışıyor mu? `--host 0.0.0.0` ile mi başladı? Kartta görünen adres doğru mu? → [`docs/backend-adresi.md`](docs/backend-adresi.md) |
| Telefon Metro'ya bağlanamıyor | Aynı Wi‑Fi; iOS'ta Expo Go için Yerel Ağ izni; olmazsa `npx expo start --tunnel` |
| Expo Go “SDK uyumsuz” diyor | Expo Go'yu güncelleyin (SDK 58 gerekli) |
| `.env` değişikliği yansımıyor | Metro'yu önbelleği temizleyerek başlatın: `cd apps/mobile && npx expo start -c` |
| Simülatör açılmıyor | Xcode'u bir kez açıp bileşenlerin kurulmasını bekleyin; `sudo xcode-select -s /Applications/Xcode.app` |
| Watchman uyarısı / hatası | Bu Mac'teki watchman kurulumu bozuk (dyld hatası); Metro onsuz çalışıyor. Düzeltmek için: `brew reinstall watchman` |

## Teknoloji notları

- **Expo Go yeterli mi?** Bu aşama için evet. Uzak push bildirimleri Expo Go'da desteklenmediğinden
  (SDK 53+) bildirim aşamasında **development build**'e geçilecek.
- **BNA UI** bileşenleri `apps/mobile/src/components/ui/` altına kopyalanmış kaynak koddur (shadcn tarzı);
  RN 0.88 tip uyumu için küçük düzeltmeler yapıldı. Yeni bileşen: `cd apps/mobile && npx bna-ui@3.0.0 add <ad>`.
- Tema değerleri: `apps/mobile/src/theme/colors.ts` (renkler) ve `apps/mobile/src/theme/tokens.ts`
  (yazı, boşluk, köşe, hareket).
- Marka varlıkları referans logodan yeniden üretilebilir:
  `uv run --no-project --with pillow python scripts/make_brand_assets.py assets/brand/yan-yana-sefkat-simgesi.png apps/mobile/assets/images`
