import { Moon, Pill, Utensils, type LucideIcon } from 'lucide-react-native';

import type { ReminderKind } from './types';

const LOCALE = 'tr-TR';

/** 24 saat biçiminde saat: "08:00" */
export function formatTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** "25 Kasım Çarşamba" */
export function formatToday(now: Date): string {
  return now.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', weekday: 'long' });
}

/** "12 Kasım 2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'Günaydın';
  if (hour >= 12 && hour < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

export const KIND_META: Record<ReminderKind, { label: string; icon: LucideIcon }> = {
  meal: { label: 'Yemek', icon: Utensils },
  medication: { label: 'İlaç', icon: Pill },
  sleep: { label: 'Uyku', icon: Moon },
};

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
