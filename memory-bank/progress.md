# İlerleme

## Aşama planı
| # | Aşama | Durum |
|---|-------|-------|
| 0 | Ortam ve proje kurulumu | **Tamamlandı** (2026-11-25) |
| 1 | Kimlik doğrulama ve kullanıcı rolleri (+ Alembic) | Bekliyor |
| 2 | Rızaya dayalı aile–yakın ilişkilendirmesi, erişim kontrolleri | Bekliyor |
| 3 | Hatırlatma kuralları: oluşturma, listeleme, tekrar | Bekliyor |
| 4 | Yaşlı birey ekranı ve “Tamamladım” onayı | Bekliyor |
| 5 | Cihaz yerel bildirimleri ve izinler (development build başlangıcı) | Bekliyor |
| 6 | Backend zamanlayıcısı, zaman aşımı ve aileye push | Bekliyor |
| 7 | Aile takip ekranı, geç onaylar, geçmiş | Bekliyor |
| 8 | Gerçek cihaz doğrulamaları, erişilebilirlik, uç durumlar | Bekliyor |

## Çalışanlar
- `GET /health` (canlılık) ve `GET /health/db` (PostgreSQL; ulaşılamazsa 503, ayrıntı sızdırmaz)
- pytest: 3 test geçiyor; ruff lint/format temiz
- Mobil: tsc + ESLint + expo-doctor (20/20) temiz; iOS simülatöründe Expo Go 58 ile çalışıyor
- Karşılama ekranı → API → DB uçtan uca doğrulandı; API kapalıyken hata + “Tekrar dene” akışı doğrulandı

## Doğrulanmayanlar
- Fiziksel telefonda çalıştırma (kullanıcının yapması gerekiyor)
- Android emülatörü / cihazı
- Büyük yazı (Dynamic Type) ve VoiceOver ile manuel kontrol

## Bilinen sorunlar
- Watchman kurulumu bozuk (Metro onsuz çalışıyor)
- Logo PNG'sinde kenarlarda yarı saydam renk kırıntıları (yeniden çizilmedi; simgede çok hafif görünür)
- PostgreSQL 14 desteği sona erdi (geliştirme için sorun değil)
