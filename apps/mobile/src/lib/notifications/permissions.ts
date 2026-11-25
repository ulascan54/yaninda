import * as Notifications from 'expo-notifications';
import { IosAuthorizationStatus } from 'expo-notifications';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { ensureNotificationSetup } from './setup';

/** Sunucuya da bu biçimde yazılır (`PUT /me/devices` → `notifications_permission`). */
export type PermissionState = 'granted' | 'denied' | 'undetermined';

function toState(settings: Notifications.NotificationPermissionsStatus): PermissionState {
  if (settings.granted) return 'granted';
  // iOS'ta kök `status` yerine `ios.status` yorumlanmalı (Expo belgesi).
  const iosStatus = settings.ios?.status;
  if (
    iosStatus === IosAuthorizationStatus.PROVISIONAL ||
    iosStatus === IosAuthorizationStatus.EPHEMERAL ||
    iosStatus === IosAuthorizationStatus.AUTHORIZED
  ) {
    return 'granted';
  }
  if (settings.status === 'undetermined') return 'undetermined';
  if (iosStatus === IosAuthorizationStatus.NOT_DETERMINED) return 'undetermined';
  return 'denied';
}

// --- Paylaşılan durum (ana ekran ve ayarlar aynı değeri görür) ---

let current: PermissionState | null = null;
const listeners = new Set<() => void>();

function publish(next: PermissionState) {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}

/** Kullanıcıya hiçbir şey göstermeden mevcut izni okur. */
export async function getNotificationPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'denied';
  try {
    const state = toState(await Notifications.getPermissionsAsync());
    publish(state);
    return state;
  } catch {
    return current ?? 'undetermined';
  }
}

/**
 * Sistem izin penceresini açar. Yalnızca kullanıcı uygulama içindeki açıklamayı görüp
 * "İzin ver"e dokunduktan sonra çağrılmalı (soğuk açılışta bağlamsız sorulmaz).
 * Android 13+'da pencere ancak bir kanal varsa çıktığı için önce kurulum yapılır.
 */
export async function requestNotificationPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'denied';
  await ensureNotificationSetup().catch(() => {});
  const state = toState(
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    })
  );
  publish(state);
  return state;
}

/** İzin reddedildiyse tekrar sorulamaz; kullanıcıyı uygulamanın sistem ayarlarına götürür. */
export function openNotificationSettings(): Promise<void> {
  return Linking.openSettings();
}

/** Ekranlarda kullanılan izin durumu. Uygulama ön plana her geldiğinde yeniden okunur. */
export function useNotificationPermission(): PermissionState | null {
  const state = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current
  );

  useEffect(() => {
    void getNotificationPermission();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void getNotificationPermission();
    });
    return () => subscription.remove();
  }, []);

  return state;
}

// --- Android: tam zamanlı alarm izni (Android 12+) ---

/**
 * Android 12+ için "Alarmlar ve hatırlatıcılar" özel erişimi. İzin yoksa bildirimler yaklaşık
 * zamanda gelir. Android 14+ yeni kurulumlarda varsayılan olarak kapalıdır. iOS'ta her zaman true.
 */
export async function canScheduleExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true; // Bilinmiyorsa kullanıcıyı gereksiz yere uyarmayalım.
  }
}

/** Sistem ayarındaki "Alarmlar ve hatırlatıcılar" ekranını açar (Android). */
export async function requestExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
}
