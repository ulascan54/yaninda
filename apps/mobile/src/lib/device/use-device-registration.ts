import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useNotificationPermission } from '@/lib/notifications';

import { registerDevice } from './registration';

/** Ön plana her gelişte değil, en fazla bu sıklıkta `last_seen_at` tazelenir. */
const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Oturum açık kullanıcının cihazını `PUT /me/devices` ile kaydeder. Her iki rol için kullanılır
 * (yaşlı birey ve aile alanlarının layout'unda çağrılır). Şu durumlarda yeniden gönderir:
 * ilk açılış, bildirim izni değişince, push token değişince ve uygulama ön plana gelince
 * (en fazla 15 dakikada bir). Ağ hataları sessizce yutulur; bir sonraki fırsatta tekrar denenir.
 */
export function useDeviceRegistration(enabled = true): void {
  const permission = useNotificationPermission();

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let lastForced = 0;

    const send = (force: boolean) => {
      if (force) lastForced = Date.now();
      registerDevice({ force }).catch(() => {});
    };

    send(true);

    const appState = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      send(Date.now() - lastForced > REFRESH_INTERVAL_MS);
    });
    const token = Notifications.addPushTokenListener(() => send(true));

    return () => {
      appState.remove();
      token.remove();
    };
  }, [enabled]);

  // İzin değişti (ör. kullanıcı Ayarlar'dan açtı): içerik farklıysa yeniden gönderilir.
  useEffect(() => {
    if (!enabled || Platform.OS === 'web' || permission === null) return;
    registerDevice().catch(() => {});
  }, [enabled, permission]);
}
