# Teknik Bağlam

## Geliştirme makinesi (2026-11-25 itibarıyla incelendi)
- macOS 26.5 (Apple Silicon, arm64), Xcode 26.6, iOS simülatörleri: iOS 17.5 ve 26.0
- Node 22.20.0, npm 10.9.3 (pnpm 8, yarn 1, bun 1.2 de kurulu; projede **npm** kullanılır)
- Python 3.12.8 + uv 0.12.3 (sistem `python3` 3.9 — kullanılmaz)
- PostgreSQL 14.17 (Homebrew, `brew services` ile çalışıyor, `/tmp:5432`)
- Docker 28 kurulu ama gerekmiyor (servis kapalı)
- Bilinen yerel sorunlar: `watchman` (dyld sembol hatası) ve CocoaPods (ffi uyarısı) bozuk.
  Expo Go akışı ikisine de ihtiyaç duymaz.

## Doğrulanan sürümler
- Expo SDK 58 (`expo@58.0.x`, 15 Ekim 2026), React Native 0.88.1, React 19.3.0
- Expo Go 58: iOS 58.0.7, Android 58.0.6 (exp.host versions API ile doğrulandı)
- Expo SDK 58 Node gereksinimi: `^22.13 || ^24.3 || ...` → Node 22.20 uygun
- BNA UI: `bna-ui@3.0.0` CLI (shadcn tarzı, bileşen kaynağını projeye kopyalar).
  Resmi belgelerde desteklenen SDK sürümü belirtilmemiş; kayıt (registry) RN 0.86 hedefliyor.
  SDK 58 ile uyum yerel olarak derleme/çalıştırma ile doğrulanmalı.

## Bildirim kısıtları (özet; ayrıntı ilgili aşamada güncellenecek)
- Expo Go: yerel bildirimler çalışır; **uzak push SDK 53+ itibarıyla desteklenmez** → development build.
- SDK 58 expo-notifications: Android `delivery: 'alarmClock'` seçeneği eklendi.
