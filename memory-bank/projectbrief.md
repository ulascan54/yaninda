# Proje Özeti — Yanında

**Slogan:** “Sevdiklerin için, her gün yanında.”

Yanında; yaşlı bireylere yemek, ilaç ve uyku saatlerini hatırlatan, aile bireylerinin bu hatırlatmaların
onaylanıp onaylanmadığını takip edebildiği bir mobil uygulamadır.

## Temel gereksinimler
- Roller: **yaşlı birey** (hatırlatmaları görür, “Tamamladım” ile onaylar) ve **aile bireyi**
  (yakınını rızaya dayalı şekilde ilişkilendirir, hatırlatma oluşturur, onay durumunu takip eder).
- Onay bir **beyandır**; ilacın gerçekten alındığını doğrulamaz. Arayüz ve veri modeli bu ayrımı korur.
- Belirlenen sürede onay gelmezse aileye bildirim **backend tarafından** gönderilir.
- Tekrarlayan hatırlatma *tanımı* ile her tarihteki *oluşum* ayrı kayıtlardır.

## Teknoloji kararları (kullanıcı tarafından belirlendi)
- Mobil: React Native + Expo (SDK 58) + Expo Go, arayüz: BNA UI
- Backend: Python + FastAPI, veritabanı: PostgreSQL
- Tek monorepo; macOS öncelikli, Android'e uygun mimari.

## Çalışma kuralları
- Küçük, çalışır, anlamlı commitler; her commit öncesi ilgili kontroller.
- Her aşama sonunda rapor ver ve **kullanıcının yönlendirmesini bekle**.
- Gizli bilgiler repoya girmez; `.env.example` kullanılır.
- Logo yeniden çizilmez / oranları değiştirilmez: `assets/brand/yan-yana-sefkat-simgesi.png`.

Ayrıntılı kaynak: kullanıcının `Yaninda_Gelistirme_Promptu.md` dosyası (repoda yok; özeti bu dosyalardadır).
