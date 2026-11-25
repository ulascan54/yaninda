import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api';

type QueryState<T> = {
  data: T | null;
  error: ApiError | null;
  /** İlk yükleme (henüz veri yok) */
  loading: boolean;
  /** Aşağı çekerek yenileme sürüyor */
  refreshing: boolean;
};

export type ApiQuery<T> = QueryState<T> & {
  /** Aşağı çekerek yenileme (göstergeli) */
  refresh: () => void;
  /** Hata sonrası yeniden deneme */
  retry: () => void;
};

const UNKNOWN_ERROR = 'Bir sorun oluştu. Lütfen tekrar deneyin.';

function toApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError(0, UNKNOWN_ERROR);
}

/**
 * Küçük veri çekme kancası: ekran her odaklandığında sessizce yeniler (ör. düzenleme ekranından
 * dönünce liste güncel olur). `key` değişince veri sıfırlanır. Yalnızca son isteğin sonucu yazılır.
 */
export function useApiQuery<T>(key: string, load: () => Promise<T>): ApiQuery<T> {
  const [state, setState] = useState<QueryState<T>>({
    data: null,
    error: null,
    loading: true,
    refreshing: false,
  });
  const loadRef = useRef(load);
  const requestId = useRef(0);
  const loadedKey = useRef<string | null>(null);

  useEffect(() => {
    loadRef.current = load;
  });

  const run = useCallback(async (mode: 'initial' | 'refresh' | 'silent') => {
    const id = ++requestId.current;
    setState((s) => ({
      data: mode === 'initial' ? null : s.data,
      error: mode === 'silent' ? s.error : null,
      loading: mode === 'initial',
      refreshing: mode === 'refresh',
    }));
    try {
      const data = await loadRef.current();
      if (id !== requestId.current) return;
      setState({ data, error: null, loading: false, refreshing: false });
    } catch (e) {
      if (id !== requestId.current) return;
      setState((s) => ({ ...s, error: toApiError(e), loading: false, refreshing: false }));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const isNewKey = loadedKey.current !== key;
      loadedKey.current = key;
      void run(isNewKey ? 'initial' : 'silent');
    }, [key, run])
  );

  const refresh = useCallback(() => void run('refresh'), [run]);
  const retry = useCallback(() => void run('initial'), [run]);

  return { ...state, refresh, retry };
}

export const REVOKED_NOTICE = 'revoked';

/**
 * Bağlantı kaldırılmışsa (API 404) aile ana ekranına bir açıklamayla döner.
 * Sözleşme: aktif care_link yoksa yakının verisi 404 döner.
 */
export function useRedirectWhenLinkGone(error: ApiError | null) {
  useEffect(() => {
    if (error?.status === 404) goHomeWithNotice(REVOKED_NOTICE);
  }, [error]);
}

export function goHomeWithNotice(notice: string) {
  router.dismissTo({ pathname: '/family', params: { notice } });
}
