import { router } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { useDeviceRegistration } from '@/lib/device';
import {
  ensureNotificationSetup,
  useNotificationPermission,
  useReminderResponses,
  type ReminderResponse,
} from '@/lib/notifications';
import { useAuth } from '@/providers/auth-provider';

import { acknowledge, refreshToday, resyncNotifications, setLockScreenDetails } from './today-store';
import type { ElderUser } from './types';

/**
 * Yaşlı birey alanı açıkken çalışan arka plan işleri (elder `_layout` içinde bir kez çağrılır):
 * - listeyi ilk açılışta ve uygulama ön plana her geldiğinde yeniler → yerel bildirimleri eşitler,
 * - bildirimdeki "Tamamladım" eylemini sunucuya iletir, bildirime dokunulursa Bugün'ü açar,
 * - bildirim izni verilince bildirimleri hemen planlar,
 * - cihazı `PUT /me/devices` ile kaydeder.
 */
export function useElderSession(): void {
  const { user } = useAuth();
  const lockScreenDetails = (user as ElderUser | null)?.lock_screen_details ?? false;
  const permission = useNotificationPermission();

  useDeviceRegistration();

  useEffect(() => {
    setLockScreenDetails(lockScreenDetails);
  }, [lockScreenDetails]);

  useEffect(() => {
    ensureNotificationSetup().catch(() => {});
    void refreshToday();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshToday();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (permission === 'granted') void resyncNotifications();
  }, [permission]);

  const onResponse = useCallback((response: ReminderResponse) => {
    try {
      router.navigate('/elder');
    } catch {
      // Gezinme henüz hazır değilse uygulama zaten Bugün ekranıyla açılır.
    }
    if (response.type === 'acknowledge') void acknowledge(response.occurrenceId);
  }, []);

  useReminderResponses(onResponse);
}
