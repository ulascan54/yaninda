import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from '@/lib/api';
import { clearAllReminderNotifications, getNotificationPermission, type PermissionState } from '@/lib/notifications';

import { getInstallationId } from './installation-id';

export type DevicePlatform = 'ios' | 'android';

export type DeviceRegistration = {
  installation_id: string;
  platform: DevicePlatform;
  expo_push_token: string | null;
  notifications_permission: PermissionState;
  app_version: string;
};

export type Device = DeviceRegistration & {
  id: string;
  last_seen_at?: string;
  disabled_at?: string | null;
};

function projectId(): string | null {
  const fromExtra = (Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined)
    ?.eas?.projectId;
  const id = (typeof fromExtra === 'string' ? fromExtra : null) ?? Constants.easConfig?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Expo Go (SDK 53+) uzak push'u desteklemez; orada token istenmez. */
export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

/**
 * Expo push token'ı mümkünse alır, değilse null döner (hata fırlatmaz):
 * Expo Go'da, izin yokken, EAS projectId tanımlı değilken veya ağ hatasında null.
 */
export async function getExpoPushTokenOrNull(permission: PermissionState): Promise<string | null> {
  if (Platform.OS === 'web' || isExpoGo() || permission !== 'granted') return null;
  const id = projectId();
  if (!id) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  } catch {
    return null; // Çevrimdışı vb.; bir sonraki ön plana gelişte tekrar denenir.
  }
}

export async function buildDeviceRegistration(): Promise<DeviceRegistration | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  const permission = await getNotificationPermission();
  return {
    installation_id: await getInstallationId(),
    platform: Platform.OS,
    expo_push_token: await getExpoPushTokenOrNull(permission),
    notifications_permission: permission,
    app_version: Constants.expoConfig?.version ?? 'unknown',
  };
}

let lastSent: string | null = null;

/**
 * `PUT /me/devices` ile cihazı kaydeder/günceller (upsert). Aynı içerik tekrar gönderilmez,
 * `force` ile zorlanabilir (ör. `last_seen_at`'i tazelemek için).
 */
export async function registerDevice(options: { force?: boolean } = {}): Promise<Device | null> {
  const body = await buildDeviceRegistration();
  if (!body) return null;
  const fingerprint = JSON.stringify(body);
  if (!options.force && fingerprint === lastSent) return null;
  const device = await api<Device>('/me/devices', { method: 'PUT', body });
  lastSent = fingerprint;
  return device;
}

/** `DELETE /me/devices/{installation_id}`. Hata olursa false döner (çıkışı engellemez). */
export async function unregisterDevice(): Promise<boolean> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return true;
  try {
    const id = await getInstallationId();
    await api<void>(`/me/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  } catch {
    return false;
  } finally {
    lastSent = null;
  }
}

/**
 * Oturum kapatmadan ÖNCE çağrılır (access token hâlâ geçerliyken): cihaz kaydını siler ve bu
 * cihazdaki planlı/görünen hatırlatma bildirimlerini kaldırır. Her iki rol için kullanılabilir.
 */
export async function cleanupDeviceBeforeSignOut(): Promise<void> {
  await Promise.all([unregisterDevice(), clearAllReminderNotifications().catch(() => {})]);
}
