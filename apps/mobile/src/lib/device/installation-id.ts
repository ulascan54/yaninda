import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY = 'yaninda.installation_id';

let cached: Promise<string> | null = null;

async function loadOrCreate(): Promise<string> {
  try {
    const existing = await SecureStore.getItemAsync(KEY);
    if (existing) return existing;
  } catch {
    // Okunamadıysa yeni kimlik üretilir; sunucu bunu yeni bir cihaz kaydı olarak görür.
  }
  const id = Crypto.randomUUID();
  try {
    await SecureStore.setItemAsync(KEY, id, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  } catch {
    // Kaydedilemese de bu oturum boyunca aynı kimlik kullanılır.
  }
  return id;
}

/**
 * Bu kurulum için kalıcı, rastgele kimlik (UUID v4). Kişisel veri veya donanım kimliği içermez;
 * yalnızca `PUT /me/devices` kaydını aynı cihaz için güncellemeye yarar.
 */
export function getInstallationId(): Promise<string> {
  cached ??= loadOrCreate();
  return cached;
}
