import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getNotificationPermission } from './permissions';
import { ensureNotificationSetup, REMINDER_CATEGORY_ID, REMINDER_CHANNEL_ID } from './setup';

/** Yerel bildirim planlamak için gereken en küçük oluşum biçimi (API `Occurrence` ile uyumlu). */
export type SchedulableOccurrence = {
  id: string;
  kind: 'meal' | 'medication' | 'sleep';
  title: string;
  scheduled_at: string;
  status: string;
};

const ID_PREFIX = 'occ:';
/** iOS en yakın 64 bekleyen yerel bildirimi tutar, gerisini atar; pay bırakıyoruz. */
export const MAX_SCHEDULED = 60;
/** Sunucu oluşumları önümüzdeki 48 saat için üretir. */
export const HORIZON_MS = 48 * 60 * 60 * 1000;
/** Çok yakın (birkaç saniye içinde) olan oluşum planlanmaz; zaten ekranda görünür. */
const MIN_LEAD_MS = 5 * 1000;

export const notificationIdFor = (occurrenceId: string) => `${ID_PREFIX}${occurrenceId}`;

const KIND_LABEL: Record<SchedulableOccurrence['kind'], string> = {
  meal: 'Yemek saati',
  medication: 'İlaç saati',
  sleep: 'Uyku saati',
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** Bildirim metni. lock_screen_details=false iken kilit ekranında hassas bilgi görünmez. */
export function reminderContent(
  occurrence: SchedulableOccurrence,
  lockScreenDetails: boolean
): Notifications.NotificationContentInput {
  const base = {
    sound: 'default' as const,
    categoryIdentifier: REMINDER_CATEGORY_ID,
    data: { occurrenceId: occurrence.id },
    priority: Notifications.AndroidNotificationPriority.HIGH,
    // Bilerek 'active' (varsayılan): sessiz mod / Odak / Rahatsız Etmeyin'i aşmaz.
    // 'critical' Apple'ın özel izniyle verilen bir yetki gerektirir; elimizde yok.
    interruptionLevel: 'active' as const,
  };
  if (!lockScreenDetails) {
    return { ...base, title: 'Yanında', body: 'Bir hatırlatmanız var. Açmak için dokunun.' };
  }
  return {
    ...base,
    title: occurrence.title,
    body: `${KIND_LABEL[occurrence.kind]} · ${formatTime(occurrence.scheduled_at)}`,
  };
}

// Eşitlemeler sırayla çalışır: iptal/planla adımları iç içe geçip çift bildirim üretmesin.
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => {});
  return next;
}

async function cancelScheduledReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((request) => request.identifier.startsWith(ID_PREFIX))
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier))
  );
}

export type SyncResult = { scheduled: number; skipped: 'no-permission' | 'unsupported' | null };

/**
 * Cihazdaki yerel hatırlatma bildirimlerini sunucudaki oluşumlarla eşitler:
 * tüm `occ:*` planları iptal edilir, `status==='scheduled'` ve geleceğe ait olanlar (en fazla 60,
 * 48 saat ufkunda) `occ:<id>` kimliğiyle yeniden planlanır. Aynı kimlik iki kez planlanmaz.
 *
 * Bildirim planlanması "teslim edildi" anlamına gelmez; sunucuya da böyle bir durum yazılmaz.
 */
export function syncReminderNotifications(
  occurrences: SchedulableOccurrence[],
  options: { lockScreenDetails: boolean }
): Promise<SyncResult> {
  if (Platform.OS === 'web') return Promise.resolve({ scheduled: 0, skipped: 'unsupported' });

  return serialize(async () => {
    await ensureNotificationSetup();
    await cancelScheduledReminders();

    if ((await getNotificationPermission()) !== 'granted') {
      return { scheduled: 0, skipped: 'no-permission' as const };
    }

    const now = Date.now();
    const upcoming = occurrences
      .filter((o) => o.status === 'scheduled')
      .map((o) => ({ o, at: Date.parse(o.scheduled_at) }))
      .filter(({ at }) => Number.isFinite(at) && at > now + MIN_LEAD_MS && at <= now + HORIZON_MS)
      .sort((a, b) => a.at - b.at)
      .slice(0, MAX_SCHEDULED);

    for (const { o, at } of upcoming) {
      await Notifications.scheduleNotificationAsync({
        identifier: notificationIdFor(o.id),
        content: reminderContent(o, options.lockScreenDetails),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(at),
          channelId: REMINDER_CHANNEL_ID,
        },
      });
    }
    return { scheduled: upcoming.length, skipped: null };
  });
}

/**
 * Onaylanan oluşumun planlı bildirimini iptal eder ve bildirim merkezinde görünüyorsa kaldırır.
 * Yalnızca sunucu onayı kabul ettikten sonra çağrılır.
 */
export function clearOccurrenceNotification(occurrenceId: string): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  const identifier = notificationIdFor(occurrenceId);
  return serialize(async () => {
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
    await Promise.all(
      presented
        .filter(
          (n) =>
            n.request.identifier === identifier ||
            n.request.content.data?.occurrenceId === occurrenceId
        )
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {}))
    );
  });
}

/** Çıkışta: bu cihazdaki tüm hatırlatma bildirimlerini (planlı ve görünen) kaldırır. */
export function clearAllReminderNotifications(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  return serialize(async () => {
    await cancelScheduledReminders().catch(() => {});
    const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
    await Promise.all(
      presented
        .filter((n) => n.request.identifier.startsWith(ID_PREFIX))
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {}))
    );
  });
}
