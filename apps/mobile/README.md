# Yanında — mobil uygulama

Expo SDK 58 + expo-router + BNA UI. Kurulum ve çalıştırma için kök dizindeki `README.md`
dosyasına, backend adresi için `docs/backend-adresi.md` dosyasına bakın.

```bash
npm install
npx expo start          # QR kod ile Expo Go'da aç
npx expo start --ios    # iOS simülatöründe aç
npx tsc --noEmit        # tip kontrolü
npx expo lint           # lint
npx expo install <paket>  # SDK uyumlu sürümle paket ekle (npm install yerine)
```

## Yapı

```
src/app/              Ekranlar (expo-router)
src/components/ui/    BNA UI bileşenleri (projeye kopyalanmış kaynak kod)
src/components/       Uygulamaya özel bileşenler
src/config/           Ortam ayarları (API adresi)
src/hooks/            Hook'lar
src/theme/            colors.ts (marka paleti) · tokens.ts (yazı, boşluk, köşe) · globals.ts (BNA ölçüleri)
assets/images/        Simge, açılış ekranı ve logo (scripts/make_brand_assets.py ile üretilir)
```
