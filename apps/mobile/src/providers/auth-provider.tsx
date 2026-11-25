import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { api, refreshSession, setSessionExpiredHandler, type TokenResponse, type User } from '@/lib/api';
import { cleanupDeviceBeforeSignOut } from '@/lib/device';
import { tokenStore } from '@/lib/token-store';

type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  /** Giriş, kayıt veya davet kabulünden dönen tokenlarla oturumu başlatır. */
  signIn: (tokens: TokenResponse) => Promise<void>;
  /** Bu cihazdaki oturumu sunucuda da kapatır. */
  signOut: () => Promise<void>;
  /** Kullanıcı bilgisini yeniden yükler. */
  reloadUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);

  const clearLocal = useCallback(async () => {
    await tokenStore.clear();
    setUser(null);
    setStatus('signedOut');
  }, []);

  // Açılışta kayıtlı oturumu geri yükle.
  useEffect(() => {
    let active = true;
    refreshSession()
      .then((tokens) => {
        if (!active) return;
        setUser(tokens?.user ?? null);
        setStatus(tokens ? 'signedIn' : 'signedOut');
      })
      .catch(() => {
        // Ağ hatası: token silinmez; kullanıcı çevrimdışıyken oturumu kaybetmesin.
        // Şimdilik giriş ekranına düşülür; çevrimdışı kullanım ilgili aşamada ele alınacak.
        if (active) setStatus('signedOut');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      void clearLocal();
    });
    return () => setSessionExpiredHandler(null);
  }, [clearLocal]);

  const signIn = useCallback(async (tokens: TokenResponse) => {
    await tokenStore.save(tokens);
    setUser(tokens.user);
    setStatus('signedIn');
  }, []);

  const signOut = useCallback(async () => {
    // Sunucudaki cihaz kaydını ve bu cihazdaki planlı bildirimleri temizle (hata olsa da devam).
    await cleanupDeviceBeforeSignOut().catch(() => {});
    const refreshToken = await tokenStore.getRefreshToken();
    if (refreshToken) {
      await api('/auth/logout', {
        method: 'POST',
        body: { refresh_token: refreshToken },
        auth: false,
      }).catch(() => {});
    }
    await clearLocal();
  }, [clearLocal]);

  const reloadUser = useCallback(async () => {
    setUser(await api<User>('/me'));
  }, []);

  const value = useMemo(
    () => ({ status, user, signIn, signOut, reloadUser }),
    [status, user, signIn, signOut, reloadUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return context;
}
