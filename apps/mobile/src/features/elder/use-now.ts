import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Dakikada bir (ve ön plana gelişte) güncellenen "şimdi". */
export function useNow(intervalMs = 30 * 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') setNow(new Date());
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [intervalMs]);
  return now;
}
