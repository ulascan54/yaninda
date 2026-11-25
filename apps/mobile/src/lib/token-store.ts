import * as SecureStore from 'expo-secure-store';

const REFRESH_KEY = 'yaninda.refresh_token';

/**
 * Refresh token cihazın güvenli deposunda (iOS Keychain / Android Keystore) tutulur.
 * Access token kısa ömürlüdür ve yalnızca bellekte tutulur.
 */
let accessToken: string | null = null;

export const tokenStore = {
  getAccessToken(): string | null {
    return accessToken;
  },

  async getRefreshToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(REFRESH_KEY);
    } catch {
      return null;
    }
  },

  async save(tokens: { access_token: string; refresh_token: string }): Promise<void> {
    accessToken = tokens.access_token;
    await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh_token, {
      // Cihaz kilidi ilk kez açıldıktan sonra erişilebilir (arka plan işleri için gerekli).
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },

  async clear(): Promise<void> {
    accessToken = null;
    try {
      await SecureStore.deleteItemAsync(REFRESH_KEY);
    } catch {
      // Silinecek bir şey yoksa sorun değil.
    }
  },
};
