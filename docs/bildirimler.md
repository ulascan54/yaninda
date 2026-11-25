# Bildirimler — tasarım, sınırlar ve kurulum

Bu belge Yanında'nın bildirimleri nasıl kullandığını, iOS/Android'in neyi garanti **etmediğini** ve
uzak push için ileride yapılacak kurulumu anlatır. Sınırlar aşağıdaki resmi kaynaklardan
okunarak yazıldı (2026-11-25); kaynakta doğrulanamayan hiçbir şey vaat edilmez.

## Özet: kim, hangi bildirimi alır?

| Kim | Ne | Nasıl | Expo Go'da çalışır mı? |
| --- | --- | --- | --- |
| Yaşlı birey | Yemek / ilaç / uyku hatırlatması | Cihazda **yerel bildirim** (`expo-notifications`), sunucudan alınan oluşumlara göre planlanır | **Evet** |
| Aile bireyi | “Henüz onaylamadı”, “geç onayladı” | Backend zamanlayıcısı → Expo Push Service → APNs/FCM (**uzak push**, Aşama 6) | **Hayır** — development build gerekir |

Yaşlı bireyin hatırlatmaları bilerek yerel bildirimdir: ağ bağlantısı gerekmez, saat geldiğinde
işletim sistemi gösterir. Aileye gidecek uyarılar ise ancak sunucu “süre doldu” dediğinde
oluştuğu için uzak push olmak zorundadır.

## Uygulamadaki akış (yaşlı birey)

- **Eşitleme:** Uygulama açılışta, ön plana her gelişte, bir onaydan sonra ve gizlilik ayarı
  değişince `GET /me/occurrences` ile bugünden itibaren önümüzdeki 48 saati alır. Cihazdaki tüm
  `occ:*` planları iptal edilir; `status = scheduled` ve saati gelecekte olan oluşumlar
  `occ:<occurrence_id>` kimliğiyle yeniden planlanır (en fazla **60** adet). Aynı kimlik tekrar
  kullanıldığı için çift bildirim oluşmaz. Kod: `apps/mobile/src/lib/notifications/schedule.ts`.
- **İzin:** Sistem izin penceresi uygulama açılır açılmaz değil, Bugün ekranındaki açıklama kartında
  kullanıcı “Bildirimlere izin ver”e dokunduğunda açılır. Reddedildiyse kart ve Ayarlar ekranı
  “Telefon ayarlarını aç” (`Linking.openSettings()`) sunar. İzin durumu cihaz kaydıyla
  (`PUT /me/devices` → `notifications_permission`) sunucuya yazılır; aile bunu görebilir.
- **Android kanalı:** `reminders` (“Hatırlatmalar”), yüksek önem (`IMPORTANCE_HIGH`: ses + üstten
  açılan bildirim), varsayılan ses, titreşim. Kanal bir kez oluşturulduktan sonra önemi/sesi kod
  ile **değiştirilemez**; kontrol kullanıcıdadır.
- **Ön planda gösterim:** `setNotificationHandler` banner + liste + ses ile ayarlıdır; uygulama
  açıkken de hatırlatma görünür.
- **“Tamamladım” eylemi:** Bildirim kategorisi `reminder` içinde “Tamamladım” düğmesi vardır ve
  uygulamayı **ön plana açar** (`opensAppToForeground: true`). Neden: onay bir ağ isteğidir ve
  uygulama kapalıyken/arka plandayken JS'in çalışması her platformda güvenilir değildir; uygulama
  açıkken sonucu (kaydedildi / bağlantı yok) kullanıcıya dürüstçe gösterebiliriz. Uygulama açılınca
  `POST /occurrences/{id}/acknowledge` çağrılır; başarılıysa ilgili bildirim bildirim merkezinden
  kaldırılır ve planı iptal edilir.
- **Bildirime dokunmak** yalnızca Bugün ekranını açar.
- **Bildirimi kaydırıp kapatmak ASLA onay sayılmaz.** Kapatma eylemi yok sayılır.
- **Çevrimdışı onay:** İstek başarısız olursa başarı gösterilmez; düğme etkin kalır ve
  “Bağlantı yok, kaydedilemedi … tekrar deneyin” denir.
- **Çıkış:** Önce `DELETE /me/devices/{installation_id}`, sonra bu cihazdaki planlı ve görünen
  hatırlatma bildirimleri silinir.

## Durumlar cihaz teslimi iddia etmez

“Bildirim planlandı” ≠ “sağlayıcı kabul etti” ≠ “cihazda gösterildi” ≠ “kullanıcı onayladı”.
Uygulama yerel bildirimin gösterildiğini sunucuya bildirmez; sunucudaki tek kullanıcı eylemi
“Tamamladım” beyanıdır. Aile push'unda da en ileri durum `provider_confirmed`'dır (Expo makbuzu);
“cihaza teslim edildi” diye bir durum yoktur, çünkü Expo/APNs/FCM bunu garanti etmez.

## Kilit ekranı gizliliği

Ayar: **Ayarlar → Kilit ekranında hatırlatma ayrıntılarını göster** (`PATCH /me`
`lock_screen_details`, varsayılan **kapalı**).

- Kapalı: başlık “Yanında”, metin “Bir hatırlatmanız var. Açmak için dokunun.”
- Açık: başlık hatırlatmanın adı (ör. “Tansiyon ilacı”), metin “İlaç saati · 08:00”.

Ayar değişince planlı bildirimler yeni metinle hemen yeniden planlanır. Telefonun kendi
“önizlemeleri gizle / hassas içeriği gizle” ayarı her durumda ayrıca geçerlidir.

## Doğrulanmış platform sınırları

### iOS
- **Bekleyen yerel bildirim sınırı 64:** “the system keeps the soonest-firing 64 notifications …
  and discards the rest” (Apple, `UILocalNotification` belgesi). Bu yüzden en fazla 60 planlıyoruz
  ve uygulama her açılışta yeniden eşitliyor. Uygulama uzun süre hiç açılmazsa 48 saatten sonrası
  için bildirim planlanmamış olur.
- **Sessiz mod / Odak / Rahatsız Etmeyin:** Normal (`active`) bildirim bunları **aşmaz**.
  `timeSensitive` düzeyi Apple'a göre “breaks through system notification controls”; `critical`
  düzeyi sessiz anahtarını aşarak ses çalar. Kritik uyarılar için
  `com.apple.developer.usernotifications.critical-alerts` yetkisi gerekir ve bu yetki Apple'a
  **başvuru formuyla** istenir. Yanında bu yetkilere sahip değildir; hatırlatmalar `active`
  düzeyindedir. (Time-sensitive için gereken yetenek ayarını resmi sayfada doğrulayamadık; bu
  yüzden kullanmıyoruz.)
- Uzak push için ücretli Apple Developer hesabı ve push anahtarı gerekir.

### Android
- **Kanallar (8.0+):** Her bildirim bir kanala atanmalı; kanal oluşturulduktan sonra davranışı
  değiştirilemez, kullanıcı istediği zaman değiştirebilir/kapatabilir.
- **Bildirim izni (13+):** İzin penceresi, en az bir kanal oluşturulmadan çıkmaz (Expo belgesi);
  bu yüzden izin istenmeden önce kanal kurulur.
- **Tam zamanlı alarm (12+):** Tam saatinde tetik için `SCHEDULE_EXACT_ALARM` gerekir
  (`app.json` içinde bildirildi). Bu izin kullanıcı tarafından verilir ve geri alınabilir; Android
  13+ hedefleyen uygulamaların yeni kurulumlarında önceden verilmez (Android 14+'ta varsayılan
  kapalı). İzin yoksa bildirim **yaklaşık** zamanda gelir. Ayarlar ekranı Android'de izin yoksa
  “Alarm iznini aç” kartı gösterir (`requestExactAlarmPermissionsAsync`).
  `USE_EXACT_ALARM` otomatik verilir ama Google Play bunu çalar saat / zamanlayıcı / takvim
  uygulamalarıyla sınırlar; kullanmıyoruz.
- **Doze:** Cihaz Doze'dayken standart alarmlar ertelenir; `setExactAndAllowWhileIdle` (Expo'nun
  varsayılan `bestEffort` teslimi) Doze'da da tetiklenir ama uygulama başına **9 dakikada en fazla
  bir** kez. Bazı üretici (OEM) Android sürümleri bu alarmları dakikalarca geciktirebilir (Expo
  belgesi). `alarmClock` teslimi gecikmez ama durum çubuğunda alarm simgesi gösterir; şimdilik
  kullanmıyoruz (Aşama 8'de gerçek cihazda değerlendirilecek).
- **Rahatsız Etmeyin:** Normal bildirim kanalı DND'yi aşmaz (kanalın `bypassDnd` ayarı
  kullanıcı/sistem iznine bağlıdır; kullanmıyoruz).

### Her iki platform
- **Teslim garanti değildir.** Kullanıcı bildirimleri kapatabilir, kanal sesini kısabilir, pil
  tasarrufu veya üretici kısıtları gecikmeye yol açabilir. Bu yüzden aile tarafı “bildirim gitti”
  değil, yalnızca “Tamamladım dedi / demedi” bilgisini gösterir.

## Expo Go ile development build farkı

| Özellik | Expo Go (SDK 58) | Development build |
| --- | --- | --- |
| Yerel bildirim planlama, kanal, kategori, “Tamamladım” düğmesi | Çalışır | Çalışır |
| Expo push token / uzak push | **Desteklenmez** (SDK 53'ten beri) | Çalışır (kimlik bilgileriyle) |
| `app.json` eklenti ayarları (bildirim rengi, `SCHEDULE_EXACT_ALARM`, APNs yetkisi) | Uygulanmaz (Expo Go'nun kendi yapılandırması geçerli) | Uygulanır |

Uygulama Expo Go'da push token **istemez** ve cihaz kaydında `expo_push_token: null` gönderir
(`Constants.executionEnvironment === 'storeClient'`). EAS `projectId` tanımlı değilse de token
istenmez.

## Development build ve uzak push kurulumu (ileride, kullanıcı tarafında)

1. `cd apps/mobile && npx expo install expo-dev-client`
2. EAS projesini bağlayın (projectId `app.json` → `extra.eas.projectId` içine yazılır):
   `npx eas-cli@latest init`
3. **iOS:** Ücretli Apple Developer hesabı gerekir. İlk development build'de EAS CLI push
   bildirimlerini etkinleştirmeyi sorar; “evet” deyin (push anahtarı oluşturulur). EAS kullanmadan
   kimlik bilgileri için `npx eas-cli@latest credentials`.
4. **Android:** Firebase projesi oluşturup FCM V1 servis hesabı anahtarını EAS'e yükleyin
   (Expo: “Add Android FCM V1 credentials”).
5. Build:
   - Yerel: `npx expo run:ios` / `npx expo run:android` (Xcode / Android Studio gerekir; bu Mac'te
     CocoaPods sorunlu olduğu için EAS önerilir), ya da
   - Bulut: `npx eas-cli@latest build --profile development --platform ios|android`
6. Build'i cihaza kurun; uygulama açılınca `PUT /me/devices` push token'ı sunucuya yazar.
   Test bildirimi: https://expo.dev/notifications
7. Backend'de `PUSH_PROVIDER=expo` (ayrıntı: `docs/api-sozlesmesi.md` Aşama 6).

## Kaynaklar (okunan resmi sayfalar)

- Expo SDK 58 Notifications: https://docs.expo.dev/versions/v58.0.0/sdk/notifications/
- Expo push kurulumu: https://docs.expo.dev/push-notifications/push-notifications-setup/
- Expo push SSS: https://docs.expo.dev/push-notifications/faq/
- Apple `UILocalNotification` (64 sınırı): https://developer.apple.com/documentation/uikit/uilocalnotification
- Apple `UNNotificationInterruptionLevel`: https://developer.apple.com/documentation/usernotifications/unnotificationinterruptionlevel
- Apple Critical Alerts yetkisi: https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.usernotifications.critical-alerts
- Android bildirim kanalları: https://developer.android.com/develop/ui/views/notifications/channels
- Android alarmlar / tam zamanlı alarm izinleri: https://developer.android.com/develop/background-work/services/alarms/schedule
- Android Doze ve App Standby: https://developer.android.com/training/monitoring-device-state/doze-standby
