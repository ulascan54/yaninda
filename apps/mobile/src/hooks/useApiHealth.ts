import { useCallback, useEffect, useState } from 'react';

import { API_URL } from '@/config/api';

export type ApiHealth =
  | 'checking' // İstek sürüyor
  | 'ok' // API ve veritabanı çalışıyor
  | 'database-unavailable' // API yanıt veriyor, veritabanına ulaşamıyor
  | 'unreachable'; // API'ye ulaşılamıyor

const TIMEOUT_MS = 5000;

async function fetchHealth(): Promise<ApiHealth> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/health/db`, { signal: controller.signal });
    if (response.ok) return 'ok';
    if (response.status === 503) return 'database-unavailable';
    return 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}

/** Kurulum doğrulaması için backend sağlık durumunu sorgular. */
export function useApiHealth() {
  const [status, setStatus] = useState<ApiHealth>('checking');

  const refresh = useCallback(async () => {
    setStatus('checking');
    setStatus(await fetchHealth());
  }, []);

  useEffect(() => {
    let active = true;
    fetchHealth().then((result) => {
      if (active) setStatus(result);
    });
    return () => {
      active = false;
    };
  }, []);

  return { status, refresh, apiUrl: API_URL };
}
