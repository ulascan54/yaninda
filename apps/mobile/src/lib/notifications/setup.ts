import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

/** Android bildirim kanalı: yaşlı bireyin hatırlatmaları. */
export const REMINDER_CHANNEL_ID = 'reminders';
/** Bildirim kategorisi (iOS/Android eylem düğmeleri). Kimlikte ':' ve '-' kullanılmaz (Expo belgesi). */
export const REMINDER_CATEGORY_ID = 'reminder';
/** "Tamamladım" eylem düğmesinin kimliği. */
export const ACK_ACTION_ID = 'ack';

let handlerConfigured = false;
let setupPromise: Promise<void> | null = null;

/**
 * Uygulama ön plandayken gelen bildirimler de gösterilsin (banner + liste + ses).
 * SDK 58'de handler yoksa da bildirim gösterilir; ama `shouldShowAlert` kaldırıldığından
 * davranışı açıkça `shouldShowBanner` / `shouldShowList` ile belirliyoruz.
 * Modül yüklenir yüklenmez çağrılmalı (soğuk açılıştaki ilk bildirim kaçmasın diye).
 */
export function configureNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    }),
  });
}

async function setup(): Promise<void> {
  configureNotificationHandler();

  if (Platform.OS === 'android') {
    // Kanal oluşturulduktan sonra önem/ses/titreşim değiştirilemez (yalnızca ad ve açıklama);
    // sonrasında kontrol tamamen kullanıcıdadır. Android 13+ izin penceresi de kanal olmadan çıkmaz.
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Hatırlatmalar',
      description: 'Yemek, ilaç ve uyku hatırlatmaları',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      enableVibrate: true,
      vibrationPattern: [0, 400, 250, 400],
      // İçerik gizliliğini bildirim metniyle biz yönetiyoruz (lock_screen_details=false iken metin
      // zaten geneldir). Kullanıcının sistem genelindeki "hassas içeriği gizle" ayarı yine geçerlidir.
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      showBadge: true,
    });
  }

  await Notifications.setNotificationCategoryAsync(
    REMINDER_CATEGORY_ID,
    [
      {
        identifier: ACK_ACTION_ID,
        buttonTitle: 'Tamamladım',
        options: {
          // Uygulamayı ön plana açıyoruz: onay bir ağ isteği gerektiriyor ve arka planda JS'in
          // çalışması her platformda (özellikle Expo Go'da ve uygulama kapalıyken) güvenilir değil.
          // Açık uygulamada isteğin sonucunu (başarı / bağlantı yok) kullanıcıya dürüstçe gösterebiliriz.
          opensAppToForeground: true,
          isAuthenticationRequired: false,
          isDestructive: false,
        },
      },
    ],
    { previewPlaceholder: 'Hatırlatma' }
  );
}

/** Kanal, kategori ve ön plan davranışını bir kez kurar. Tekrar çağrılması güvenlidir. */
export function ensureNotificationSetup(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  setupPromise ??= setup().catch((error: unknown) => {
    setupPromise = null; // Bir sonraki çağrıda yeniden denensin.
    throw error;
  });
  return setupPromise;
}
