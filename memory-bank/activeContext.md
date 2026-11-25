# Aktif Bağlam

## Şu anki odak
Aşama 0 (ortam ve proje kurulumu) **tamamlandı**. Kullanıcının yönlendirmesi bekleniyor;
sıradaki önerilen aşama: **Aşama 1 — kimlik doğrulama ve kullanıcı rolleri**.

## Son değişiklikler (2026-11-25)
- Monorepo, FastAPI iskeleti, `/health` ve `/health/db`, PostgreSQL bağlantısı ve testler.
- Expo SDK 58 uygulaması, BNA UI + marka teması, simge/açılış/adaptive icon varlıkları.
- Karşılama ekranı (logo, ad, slogan, backend durum kartı) iOS simülatöründe doğrulandı.
- README, `docs/backend-adresi.md`, Makefile, `scripts/db_setup.sh`.

## Açık kararlar / kullanıcıya sorulacaklar
- Aşama 1'de kimlik doğrulama yöntemi (telefon+SMS kodu, e-posta+parola, davet kodu?) — yaşlı
  kullanıcılar için en az sürtünmeli yöntem seçilmeli.
- Logo PNG'sinde kenarlarda yarı saydam küçük renk kırıntıları var; temiz bir dışa aktarım istenebilir.
- Watchman bozuk; `brew reinstall watchman` kullanıcının onayıyla yapılabilir.

## Tercihler / desenler
- Kullanıcıyla Türkçe iletişim; commit mesajları İngilizce Conventional Commits.
- Her aşama sonunda dur ve yönlendirme bekle.
