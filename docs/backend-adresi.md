# Mobil uygulamanın backend adresi

Mobil uygulama API adresini şu sırayla belirler (`apps/mobile/src/config/api.ts`):

1. **`EXPO_PUBLIC_API_URL`** tanımlıysa o kullanılır.
2. Tanımlı değilse **Metro'yu çalıştıran Mac'in adresi + `:8100`** kullanılır. Expo Go bu adresi
   bağlandığı Metro sunucusundan öğrenir (`hostUri`). Çoğu durumda ek ayar gerekmez.
3. Hiçbiri yoksa `http://localhost:8100`.

Karşılama ekranındaki durum kartı, kullanılan adresi ve bağlantı sonucunu gösterir.

> API varsayılan olarak **8100** portunda çalışır. (Bu Mac'te 8000 portunu başka bir proje kullanıyor.)

## Ön koşul: API tüm ağ arayüzlerini dinlemeli

```bash
make api          # = uv run fastapi dev ... --host 0.0.0.0 --port 8100
```

`--host 0.0.0.0` olmadan API yalnızca `localhost`'u dinler; fiziksel telefon bağlanamaz.

## iOS simülatörü

Ek ayar gerekmez. Simülatör Mac'in ağını paylaşır; `localhost` doğrudan Mac'e gider.
Elle ayarlamak isterseniz `apps/mobile/.env`:

```
EXPO_PUBLIC_API_URL=http://localhost:8100
```

## Fiziksel telefon (Expo Go)

1. Telefon ve Mac **aynı Wi‑Fi ağında** olmalı (misafir ağları cihazları birbirinden yalıtabilir).
2. Mac'in yerel IP adresini öğrenin:
   ```bash
   ipconfig getifaddr en0
   ```
3. Genelde otomatik algılama yeterlidir. Gerekirse `apps/mobile/.env` dosyasına yazın:
   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.20:8100
   ```
4. Değişiklikten sonra Metro'yu önbelleği temizleyerek yeniden başlatın: `npx expo start -c`
5. İlk açılışta iOS, Expo Go için **Yerel Ağ** izni ister; **İzin Ver** seçilmelidir.
   (Sonradan: Ayarlar → Gizlilik ve Güvenlik → Yerel Ağ → Expo Go.)
6. macOS güvenlik duvarı açıksa gelen bağlantılara izin verin
   (Sistem Ayarları → Ağ → Güvenlik Duvarı → Seçenekler → Python).
7. Telefonun tarayıcısından `http://<MAC_IP>:8100/health` adresini açarak ağ erişimini test edebilirsiniz.

## Android emülatörü

Emülatörde `localhost` emülatörün kendisidir. Otomatik algılama genelde çalışır; çalışmazsa:

```
EXPO_PUBLIC_API_URL=http://10.0.2.2:8100
```

## Notlar

- `EXPO_PUBLIC_` değişkenleri uygulama paketine gömülür; buraya gizli bilgi yazılmaz.
- Expo Go geliştirme sırasında düz HTTP'ye izin verir. Production'da HTTPS kullanılacak;
  development/production build aşamasında iOS ATS ve Android cleartext ayarları ayrıca ele alınacak.
