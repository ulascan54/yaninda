import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { ACK_ACTION_ID } from './setup';

export type ReminderResponse =
  /** Kullanıcı bildirimdeki "Tamamladım" düğmesine bastı. */
  | { type: 'acknowledge'; occurrenceId: string }
  /** Kullanıcı bildirimin kendisine dokundu: yalnızca uygulama açılır. */
  | { type: 'open'; occurrenceId: string | null };

// Soğuk açılışta aynı yanıt hem dinleyiciden hem `getLastNotificationResponse`'tan gelebilir.
const handled = new Set<string>();

function keyOf(response: Notifications.NotificationResponse): string {
  return `${response.notification.request.identifier}|${response.actionIdentifier}|${response.notification.date}`;
}

function toReminderResponse(response: Notifications.NotificationResponse): ReminderResponse | null {
  const raw = response.notification.request.content.data?.occurrenceId;
  const occurrenceId = typeof raw === 'string' ? raw : null;

  if (response.actionIdentifier === ACK_ACTION_ID) {
    return occurrenceId ? { type: 'acknowledge', occurrenceId } : null;
  }
  if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
    return { type: 'open', occurrenceId };
  }
  // Diğer her şey (ör. iOS'ta bildirimi kapatma eylemi) yok sayılır:
  // bildirimi kaydırıp kapatmak ASLA onay sayılmaz.
  return null;
}

/**
 * Bildirim etkileşimlerini dinler: uygulama açıkken / arka plandayken gelenler ve uygulamayı
 * soğuk başlatan son etkileşim. Her yanıt bir kez işlenir.
 */
export function useReminderResponses(onResponse: (response: ReminderResponse) => void): void {
  const handlerRef = useRef(onResponse);
  useEffect(() => {
    handlerRef.current = onResponse;
  }, [onResponse]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const process = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const key = keyOf(response);
      if (handled.has(key)) return;
      handled.add(key);
      const parsed = toReminderResponse(response);
      if (parsed) handlerRef.current(parsed);
    };

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      process(response);
      Notifications.clearLastNotificationResponse();
    });

    // Uygulamayı bildirimle soğuk başlatma durumu.
    process(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();

    return () => subscription.remove();
  }, []);
}
