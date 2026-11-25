# Ürün Bağlamı

## Neden var?
Yaşlı bireyler günlük rutinlerini (yemek, ilaç, uyku) aksatabiliyor; uzakta yaşayan aile bireyleri ise
yakınlarının iyi olup olmadığından ancak telefonla haberdar olabiliyor. Yanında, hatırlatma + beyan + takip
döngüsünü sade bir arayüzle kurar.

## Temel akış
1. Aile bireyi, yakını için yemek/ilaç/uyku hatırlatması oluşturur (saat, tekrar düzeni, onay bekleme süresi).
2. Belirlenen saatte yaşlı bireyin telefonuna sesli (bildirim sesi) bildirim gelir.
3. “Tamamladım” → o günün **oluşumu** tamamlandı olarak kaydedilir, mümkün olan aktif bildirimler temizlenir.
4. Süre içinde onay yoksa ilişkili aile bireylerine backend bildirim gönderir.
5. Aile, onaylandı / süresinde onaylanmadı / geç onaylandı durumlarını görür.

## Durum ayrımları (veri modelinde korunacak)
- Bildirim *planlandı* ≠ sağlayıcı *kabul etti* ≠ cihazda *teslim bilgisi var* ≠ kullanıcı *onayladı*.
- Ölçülemeyen teslim durumu başarılı sayılmaz.
- Süresi geçen hatırlatma kendiliğinden tamamlandı sayılmaz; geç onay ayrı durumdur.
- OS bildirimini kaydırıp kapatmak “tamamlandı” anlamına gelmez.

## Kullanıcı deneyimi hedefleri
- Sıcak, sakin, güven veren; geniş butonlar (≥56pt), büyük yazı (gövde 18–20, işlem 20–24),
  sistem yazı büyütmeye uyum, WCAG AA kontrast, durumlar renk + metin + simge ile.
- Saygılı, kısa Türkçe; çocuklaştırıcı dil yok. Kısa, sakin animasyonlar; azaltılmış hareket desteği.
- Kilit ekranında hassas içerik kullanıcı tercihine bağlı.
