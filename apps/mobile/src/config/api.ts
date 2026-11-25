import Constants from 'expo-constants';

const DEFAULT_API_PORT = 8100;

/**
 * Backend adresini belirler.
 *
 * 1. `EXPO_PUBLIC_API_URL` tanımlıysa her zaman o kullanılır (bkz. `.env.example`).
 * 2. Tanımlı değilse, geliştirme sırasında Metro sunucusunun çalıştığı bilgisayarın adresi
 *    (`hostUri`, ör. `192.168.1.20:8081`) alınır ve 8100 portu kullanılır. Böylece iOS simülatörü,
 *    Android emülatörü ve aynı Wi‑Fi ağındaki fiziksel telefon ek ayar gerektirmeden çalışır.
 * 3. Hiçbiri yoksa `http://localhost:8100` (yalnızca iOS simülatöründe çalışır).
 */
export function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/+$/, '');
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(':')[0];
  if (host) {
    return `http://${host}:${DEFAULT_API_PORT}`;
  }

  return `http://localhost:${DEFAULT_API_PORT}`;
}

export const API_URL = resolveApiUrl();
