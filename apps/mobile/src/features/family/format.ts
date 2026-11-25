// Tarih/saat biçimlendirme: tr-TR, 24 saat. Gün adları elle tutulur ki her cihazda aynı görünsün
// (ör. "25 Kasım Çarşamba").

import type { ReminderKind } from './types';

const MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];
/** JS Date.getDay() sırası (0 = Pazar) */
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

/** ISO hafta günleri 1..7 (Pzt..Paz) için kısa ve uzun adlar */
export const ISO_WEEKDAYS: { value: number; short: string; long: string }[] = [
  { value: 1, short: 'Pzt', long: 'Pazartesi' },
  { value: 2, short: 'Sal', long: 'Salı' },
  { value: 3, short: 'Çar', long: 'Çarşamba' },
  { value: 4, short: 'Per', long: 'Perşembe' },
  { value: 5, short: 'Cum', long: 'Cuma' },
  { value: 6, short: 'Cmt', long: 'Cumartesi' },
  { value: 7, short: 'Paz', long: 'Pazar' },
];

const pad = (n: number) => String(n).padStart(2, '0');

/** UTC ISO zamanı cihazın yerel saatinde "08:02" olarak gösterir. */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "25 Kasım Çarşamba" */
export function formatDayLong(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${WEEKDAYS[d.getDay()]}`;
}

/** "YYYY-MM-DD" (yerel gün) → Date (yerel gece yarısı) */
export function parseLocalDate(localDate: string): Date {
  const [y, m, d] = localDate.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function toLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "Bugün", "Dün" ya da "25 Kasım Çarşamba" */
export function formatDayHeading(localDate: string, now = new Date()): string {
  const today = toLocalDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const label = formatDayLong(parseLocalDate(localDate));
  if (localDate === today) return `Bugün · ${label}`;
  if (localDate === toLocalDateKey(yesterday)) return `Dün · ${label}`;
  return label;
}

/** "25 Kasım 14:30" */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * [1..7] → "Her gün"; [1..5] → "Hafta içi"; [1,3,5] → "Pzt, Çar, Cum".
 * `long: true` ekran okuyucu için gün adlarını tam yazar.
 */
export function formatWeekdays(weekdays: number[], long = false): string {
  const set = new Set(weekdays);
  if (set.size === 7) return 'Her gün';
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'Hafta içi';
  if (set.size === 2 && set.has(6) && set.has(7)) return 'Hafta sonu';
  return ISO_WEEKDAYS.filter((d) => set.has(d.value))
    .map((d) => (long ? d.long : d.short))
    .join(', ');
}

/** Son görülmeden bu yana geçen tam gün sayısı */
export function daysSince(iso: string | null | undefined, now = new Date()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / 86_400_000);
}

export const KIND_LABELS: Record<ReminderKind, string> = {
  meal: 'Yemek',
  medication: 'İlaç',
  sleep: 'Uyku',
};

export const KIND_DEFAULT_TITLES: Record<ReminderKind, string> = {
  meal: 'Kahvaltı',
  medication: 'İlaç',
  sleep: 'Uyku',
};

/** Cihazın IANA saat dilimi; alınamazsa Europe/Istanbul */
export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
  } catch {
    return 'Europe/Istanbul';
  }
}
