# API sözleşmesi (Aşama 1–7)

Backend ve mobil uygulama bu sözleşmeye göre paralel geliştirilir. Değişiklik gerekirse önce bu dosya
güncellenir. Tüm uç noktalar `/api/v1` önekiyle; gövde ve yanıtlar JSON; zamanlar **ISO 8601 UTC**
(`2026-11-25T07:30:00Z`); kimlikler UUID. Hata yanıtı: `{"detail": "<Türkçe, kullanıcıya gösterilebilir mesaj>"}`
(422 doğrulama hatalarında FastAPI'nin varsayılan biçimi).

Yetki kısaltmaları: **F** = aile bireyi (`role=family`), **E** = yaşlı birey (`role=elder`),
**Herkes** = oturum gerekmez. Bir aile bireyi bir yaşlı bireyin verisine **yalnızca aktif bir
`care_link` varsa** erişebilir; yoksa **404** döner (varlık sızdırılmaz).

---

## Aşama 1 — Kimlik doğrulama (uygulandı)

| Yöntem | Yol | Yetki | Gövde → Yanıt |
| --- | --- | --- | --- |
| POST | `/auth/register` | Herkes | `{email, password(8–128), display_name}` → 201 `TokenResponse` (rol: family) |
| POST | `/auth/login` | Herkes | `{email, password}` → `TokenResponse` |
| POST | `/auth/refresh` | Herkes | `{refresh_token}` → `TokenResponse` (rotasyon) |
| POST | `/auth/logout` | Herkes | `{refresh_token}` → 204 |
| GET | `/me` | F, E | → `User` |
| POST | `/elder-invites` | F | `{elder_display_name}` → 201 `{code:"ABCD-EFGH", elder_display_name, expires_at}` |
| POST | `/elder-invites/preview` | Herkes | `{code}` → `{inviter_display_name, elder_display_name, expires_at}` / 404 |
| POST | `/elder-invites/redeem` | Herkes | `{code}` → 201 `TokenResponse` (yeni yaşlı birey hesabı) |

`User = {id, role, display_name, email|null}` — Aşama 5'te `lock_screen_details: bool` eklenir (aşağıda).
`TokenResponse = {access_token, refresh_token, token_type:"bearer", expires_in, user: User}`

---

## Aşama 2 — Rızaya dayalı aile–yakın ilişkisi

### Veri
`care_links`: `id, family_user_id → users, elder_user_id → users, status ('active'|'revoked'),
consented_at (yaşlı bireyin kabul anı), created_at, revoked_at, revoked_by_user_id`.
Aynı (family, elder) çifti için en fazla bir **aktif** kayıt (kısmi benzersiz indeks).

- **Yeni yaşlı birey davetinin kabulü** (`/elder-invites/redeem`) artık aynı işlemde davet edenle
  `care_link(status=active, consented_at=now)` oluşturur.
- **Mevcut bir yaşlı bireye ikinci aile bireyi eklemek:** aile bireyi bir *bağlantı kodu* üretir;
  oturumu açık yaşlı birey kodu kendi cihazında girip **açıkça kabul eder**.
- **Yeni cihazda yeniden giriş:** yaşlı bireyle aktif bağı olan bir aile bireyi *giriş kodu* üretir;
  yaşlı birey yeni cihazda bu kodla (Aşama 1'deki davet ekranından) giriş yapar. Yeni hesap oluşmaz.

Kod türleri tek tabloda: `elder_invites.kind ∈ {'new_elder','link_existing','device_login'}`,
`target_elder_user_id`: `new_elder` ve `link_existing` için boş (yaşlı birey kabul anında belli olur),
`device_login` için zorunlu.
Kod biçimi, süresi (48 sa), tek kullanımlık olması ve hash'li saklanması Aşama 1 ile aynı.

### Uç noktalar
| Yöntem | Yol | Yetki | Açıklama |
| --- | --- | --- | --- |
| GET | `/care-links` | F, E | F: bağlı yaşlı bireyler; E: kendisini takip eden aile bireyleri → `CareLink[]` (yalnızca aktif) |
| DELETE | `/care-links/{id}` | F, E | İlişkiyi taraflardan biri sonlandırır → 204. Diğer tarafın erişimi anında biter. |
| POST | `/elder-invites` | F | Gövdeye isteğe bağlı `kind` eklenir: `"new_elder"` (varsayılan, `elder_display_name` zorunlu) veya `"link_existing"` (ad gerekmez) |
| POST | `/elders/{elder_id}/login-codes` | F (bağlı) | Yeni cihaz için giriş kodu → 201 `{code, expires_at}` |
| POST | `/elder-invites/preview` | Herkes / E | Yanıta `kind` eklenir. `link_existing` kodu yalnızca oturumu açık E ile önizlenir/kabul edilir. |
| POST | `/elder-invites/redeem` | Herkes | `new_elder` → yeni hesap + link; `device_login` → mevcut yaşlı bireye oturum (201 `TokenResponse`) |
| POST | `/elder-invites/accept-link` | E | `{code}` (`link_existing`) → 201 `CareLink` |

`CareLink = {id, family_user: {id, display_name}, elder_user: {id, display_name}, consented_at, created_at}`

---

## Aşama 3 — Hatırlatma kuralları

### Veri
`reminder_rules`: `id, elder_user_id, created_by_user_id, kind ('meal'|'medication'|'sleep'),
title (1–80; ör. "Tansiyon ilacı"), note (0–300, isteğe bağlı), local_time ("HH:MM", 24 saat),
weekdays (int dizi, ISO 1=Pzt … 7=Paz; boş değil), timezone (IANA, ör. "Europe/Istanbul"),
ack_window_minutes (5–240, varsayılan 30: planlanan saatten sonra onay bekleme süresi),
active (bool), created_at, updated_at`.

Bir kural = günde tek saat. Günde 3 öğün → 3 kural. Tanım değişince **gelecekteki, henüz
gerçekleşmemiş** oluşumlar yeniden hesaplanır; geçmiş oluşumlar değişmez.

### Uç noktalar
| Yöntem | Yol | Yetki |
| --- | --- | --- |
| GET | `/elders/{elder_id}/reminder-rules` | F (bağlı) |
| POST | `/elders/{elder_id}/reminder-rules` | F (bağlı) → 201 `ReminderRule` |
| PATCH | `/reminder-rules/{id}` | F (bağlı) — kısmi güncelleme |
| DELETE | `/reminder-rules/{id}` | F (bağlı) → 204 (yumuşak: `active=false`; geçmiş korunur) |

`ReminderRule = {id, elder_user_id, kind, title, note, local_time, weekdays, timezone, ack_window_minutes, active, created_at, updated_at}`

---

## Aşama 4 — Oluşumlar ve “Tamamladım”

### Veri
`reminder_occurrences`: `id, rule_id, elder_user_id, local_date (kuralın saat dilimine göre gün),
scheduled_at (UTC), deadline_at (= scheduled_at + ack_window), status, acknowledged_at, missed_at,
created_at`. **Benzersiz (rule_id, local_date)** → aynı gün için asla ikinci kayıt oluşmaz.

`status`:
- `scheduled` — bekleniyor
- `acknowledged` — süre içinde onaylandı
- `missed` — süre doldu, onay yok (aile bilgilendirilir)
- `acknowledged_late` — süre dolduktan **sonra** onaylandı (geç onay; `missed_at` korunur)
- `cancelled` — kural silindi/değiştirildi (gelecekteki oluşum iptal)

Kurallar:
- Onay **beyandır**; “ilacı aldı” değil, “Tamamladım dedi” anlamına gelir. UI metinleri buna uygun.
- Süresi geçen oluşum **asla** kendiliğinden `acknowledged` olmaz.
- Onay penceresi `scheduled_at − 60 dk`'dan itibaren açılır; daha erken onay 409.
- Onay idempotenttir: zaten onaylanmışsa aynı yanıt (200) döner.
- Onay ile zaman aşımı yarışı: her ikisi de koşullu tek `UPDATE … WHERE status = …` ile yapılır;
  hangisi önce işlenirse kazanır, diğeri tutarlı sonucu görür (`missed` → onay gelirse `acknowledged_late`).
- **Saat dilimi / yaz saati:** `local_date + local_time` kuralın `timezone`'una göre UTC'ye çevrilir.
  Var olmayan yerel saat (ileri alma) → bir sonraki geçerli dakikaya kaydırılır; iki kez yaşanan saat
  (geri alma) → ilk geçiş (`fold=0`).
- Oluşumlar backend tarafından **önümüzdeki 48 saat** için üretilir (worker, Aşama 6) ve ayrıca
  kural oluşturulup/güncellendiğinde hemen üretilir (cihaz yerel bildirim planlayabilsin diye).

### Uç noktalar
| Yöntem | Yol | Yetki | Açıklama |
| --- | --- | --- | --- |
| GET | `/me/occurrences?from=&to=` | E | Kendi oluşumları (varsayılan: bugün 00:00 − yarın 24:00, yerel) → `Occurrence[]` (`scheduled_at`'e göre sıralı) |
| POST | `/occurrences/{id}/acknowledge` | E (sahibi) | → 200 `Occurrence`. Erken: 409. İptal edilmiş: 409. |
| GET | `/elders/{elder_id}/occurrences?from=&to=&status=` | F (bağlı) | Takip/geçmiş (Aşama 7) |

`Occurrence = {id, rule_id, kind, title, note, local_date, scheduled_at, deadline_at, status, acknowledged_at, missed_at, is_late: bool}`

---

## Aşama 5 — Cihaz bildirimleri ve izinler (mobil ağırlıklı)

- Yaşlı bireyin cihazı `GET /me/occurrences` ile önümüzdeki oluşumları alır ve **yerel bildirim**
  (expo-notifications) planlar: bildirim `identifier = "occ:<occurrence_id>"`; sesli (varsayılan ses);
  Android'de `reminders` kanalı (yüksek önem). iOS'ta bekleyen yerel bildirim sınırı (64) nedeniyle en
  fazla ~48 saat / 60 bildirim planlanır; uygulama her açılışta ve ön plana gelişte yeniden eşitler
  (eskiler iptal → yeniler planlanır; aynı kimlikle çift bildirim oluşmaz).
- Bildirimde “Tamamladım” eylem düğmesi (kategori `reminder`) uygulamayı açar ve
  `/occurrences/{id}/acknowledge` çağrılır. Bildirimi kaydırıp kapatmak **onay değildir**.
- Onaydan sonra ilgili gösterilen bildirim temizlenir (`dismissNotificationAsync`).
- Kilit ekranı gizliliği: kullanıcı tercihi `lock_screen_details` (varsayılan **false**). false iken
  bildirim metni genel olur (“Bir hatırlatmanız var”), true iken başlık gösterilir (“Tansiyon ilacı”).
  - `PATCH /me` | F, E | `{display_name?, lock_screen_details?}` → `User`
- Bildirim izni verilmemişse uygulama içinde açık bir uyarı + Ayarlar'a yönlendirme gösterilir; aile
  tarafına da görünür olması için cihaz kaydına izin durumu yazılır (aşağıda).

### Cihaz kaydı (her iki rol)
| Yöntem | Yol | Yetki | Gövde |
| --- | --- | --- | --- |
| PUT | `/me/devices` | F, E | `{installation_id, platform ('ios'|'android'), expo_push_token|null, notifications_permission ('granted'|'denied'|'undetermined'), app_version}` → 200 `Device` (upsert, `installation_id` ile) |
| DELETE | `/me/devices/{installation_id}` | F, E | Çıkışta → 204 |

`devices`: `id, user_id, installation_id (benzersiz), platform, expo_push_token, notifications_permission,
app_version, last_seen_at, disabled_at (DeviceNotRegistered sonrası)`.
Aile bireyi yakınının bildirim izni kapalıysa `GET /care-links` yanıtındaki elder bilgisinde
`notifications_permission` (en son görülen cihazınki) ve `last_seen_at` görür.

---

## Aşama 6 — Backend zamanlayıcı ve aileye bildirim

- Ayrı süreç: `uv run python -m yaninda_api.worker` (her ~30 sn bir döngü; Redis/kuyruk servisi yok).
  Birden fazla worker güvenli: satırlar `FOR UPDATE SKIP LOCKED` ile alınır.
- Görevler:
  1. **Oluşum üretimi:** aktif kurallar için önümüzdeki 48 saat (idempotent; benzersiz kısıt).
  2. **Zaman aşımı:** `status='scheduled' AND deadline_at < now()` → `missed` (koşullu UPDATE).
     Aynı işlemde her aktif aile bağı için `notification_outbox` satırı eklenir:
     benzersiz `(occurrence_id, recipient_user_id, kind='missed')` → tekrar denemeler çift bildirim üretmez.
  3. **Gönderim:** outbox'tan bekleyenleri al, alıcının etkin cihazlarına Expo Push ile gönder.
  4. **Makbuz kontrolü:** ~15 dk sonra Expo push receipt sorgula.
- `notification_outbox`: `id, occurrence_id, recipient_user_id, kind ('missed'), status, attempts,
  next_attempt_at, last_error, created_at`.
- `notification_deliveries` (cihaz başına): `id, outbox_id, device_id, status, expo_ticket_id,
  expo_receipt_id, error, updated_at` — `status`:
  `pending` → `accepted_by_provider` (Expo ticket ok) → `provider_confirmed` (receipt ok) | `failed`.
  **“Cihaza teslim edildi” durumu yoktur**: Expo/APNs/FCM bunu garanti etmez; ölçülemeyen teslim
  başarılı sayılmaz. `DeviceNotRegistered` → cihaz `disabled_at` ile devre dışı.
- Push sağlayıcısı ayarı: `PUSH_PROVIDER=log` (geliştirme: yalnızca log'a yazar, varsayılan) veya
  `expo` (`EXPO_ACCESS_TOKEN` isteğe bağlı). Gerçek push için development build + Apple/FCM
  kimlik bilgileri gerekir (kullanıcı tarafında).
- Aile bildirim metni: başlık “{Yakın adı} henüz onaylamadı”, gövde “{saat} {başlık} hatırlatması
  {ack_window} dakikadır onay bekliyor.” Hassas içerik aile tarafında gösterilir (aile tercihi sonraya).
- Geç onayda (missed → acknowledged_late) aileye ikinci bildirim `kind='late_ack'`
  (“{Yakın adı} {başlık} hatırlatmasını geç onayladı”) — aynı benzersizlik kuralıyla.

---

## Aşama 7 — Aile takip ekranı ve geçmiş

| Yöntem | Yol | Yetki | Açıklama |
| --- | --- | --- | --- |
| GET | `/elders/{elder_id}/today` | F (bağlı) | Bugünün oluşumları + özet `{total, acknowledged, acknowledged_late, missed, pending}` |
| GET | `/elders/{elder_id}/occurrences?from=&to=&status=` | F (bağlı) | Geçmiş (en fazla 31 gün aralık), yeni→eski |
| GET | `/me/notifications?limit=` | F | Aileye giden bildirim kayıtları (outbox + teslim durumları) — “bildirim gönderildi mi?” görünürlüğü |

Gösterim kuralları (mobil): durumlar her zaman **simge + metin** ile; “Onaylandı” (✓),
“Geç onaylandı · 08:47” (saat ile), “Onaylanmadı” (✕), “Bekleniyor” (saat). Onay metni:
“Tamamladım dedi” — ilacın alındığını doğrulamadığımızı belirten kısa açıklama takip ekranında bir kez gösterilir.
