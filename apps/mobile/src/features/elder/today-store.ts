import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '@/lib/api';
import { clearOccurrenceNotification, HORIZON_MS, syncReminderNotifications } from '@/lib/notifications';

import { acknowledgeOccurrence, fetchMyOccurrences } from './api';
import { addDays, startOfDay } from './format';
import type { Occurrence } from './types';

/**
 * Yaşlı bireyin oluşum listesi için tek, bellekte tutulan kaynak. Ana ekran, bildirim eylemleri ve
 * ayarlar aynı durumu paylaşır. Bilerek kalıcı depolama kullanılmaz: çevrimdışıyken son başarılı
 * liste (bellekte) gösterilir ve açıkça "Bağlantı yok" denir.
 */
export type TodayState = {
  /** Bugün 00:00'dan önümüzdeki 48 saate kadar oluşumlar (`scheduled_at`'e göre sıralı). */
  items: Occurrence[];
  /** En az bir kez başarıyla yüklendi mi? */
  loaded: boolean;
  loading: boolean;
  /** Son yenileme ağ hatasıyla bitti (gösterilen liste eski olabilir). */
  offline: boolean;
  error: string | null;
  updatedAt: number | null;
  /** Son başarılı onayın sakin teyidi. */
  confirmation: { occurrenceId: string; title: string; late: boolean } | null;
  /** Onay isteği süren oluşumlar. */
  pending: string[];
  /** Oluşum başına son onay hatası (kullanıcıya gösterilir). */
  ackErrors: Record<string, string>;
};

const initial: TodayState = {
  items: [],
  loaded: false,
  loading: false,
  offline: false,
  error: null,
  updatedAt: null,
  confirmation: null,
  pending: [],
  ackErrors: {},
};

let state: TodayState = initial;
const listeners = new Set<() => void>();

function setState(patch: Partial<TodayState> | ((s: TodayState) => Partial<TodayState>)) {
  const next = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function sortByTime(items: Occurrence[]): Occurrence[] {
  return [...items].sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
}

let lockScreenDetails = false;

/** Bildirim metninin gizlilik tercihi (kullanıcı bilgisinden). Değişince yeniden eşitlenir. */
export function setLockScreenDetails(value: boolean) {
  if (value === lockScreenDetails) return;
  lockScreenDetails = value;
  if (state.loaded) void syncReminderNotifications(state.items, { lockScreenDetails }).catch(() => {});
}

/** Yerel bildirimleri eldeki listeyle yeniden eşitler (ör. izin verildikten sonra). */
export function resyncNotifications(): Promise<unknown> {
  if (!state.loaded) return refreshToday();
  return syncReminderNotifications(state.items, { lockScreenDetails }).catch(() => {});
}

let inFlight: Promise<void> | null = null;

/** Sunucudan listeyi alır ve ardından yerel bildirimleri eşitler. Eşzamanlı çağrılar birleştirilir. */
export function refreshToday(): Promise<void> {
  inFlight ??= (async () => {
    setState({ loading: true });
    try {
      const now = new Date();
      const items = sortByTime(
        await fetchMyOccurrences({
          from: startOfDay(now),
          // Bugünün tamamı + bildirim ufku (48 saat), hangisi daha uzaksa.
          to: new Date(Math.max(addDays(startOfDay(now), 1).getTime(), now.getTime() + HORIZON_MS)),
        })
      );
      setState({ items, loaded: true, offline: false, error: null, updatedAt: Date.now() });
      await syncReminderNotifications(items, { lockScreenDetails }).catch(() => {});
    } catch (e) {
      const offline = e instanceof ApiError && e.status === 0;
      setState({
        offline,
        error: offline ? null : e instanceof ApiError ? e.message : 'Liste yüklenemedi.',
      });
    } finally {
      setState({ loading: false });
      inFlight = null;
    }
  })();
  return inFlight;
}

const EARLY_MESSAGE =
  'Bu hatırlatmanın saati henüz gelmedi. Saatinden en fazla 1 saat önce “Tamamladım” diyebilirsiniz.';
const CANCELLED_MESSAGE = 'Bu hatırlatma iptal edilmiş; onaylamanıza gerek yok.';
const OFFLINE_MESSAGE =
  'Bağlantı yok, kaydedilemedi. İnternet bağlantınızı kontrol edip biraz sonra tekrar deneyin.';

function ackErrorMessage(error: unknown, occurrence: Occurrence | undefined): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return OFFLINE_MESSAGE;
    if (error.status === 409) {
      return occurrence?.status === 'cancelled' ? CANCELLED_MESSAGE : EARLY_MESSAGE;
    }
    if (error.status === 404) return 'Bu hatırlatma artık bulunamadı. Liste yenileniyor.';
    return error.message;
  }
  return 'Kaydedilemedi. Lütfen tekrar deneyin.';
}

/**
 * "Tamamladım": sunucu onayı kabul ederse listeyi günceller, ilgili bildirimi temizler, teyit
 * gösterir ve ekran okuyucuya duyurur. Başarısızsa ASLA başarılı gibi davranmaz.
 */
export async function acknowledge(occurrenceId: string): Promise<boolean> {
  if (state.pending.includes(occurrenceId)) return false;
  setState((s) => {
    const ackErrors = { ...s.ackErrors };
    delete ackErrors[occurrenceId];
    return { pending: [...s.pending, occurrenceId], ackErrors };
  });

  try {
    const updated = await acknowledgeOccurrence(occurrenceId);
    const late = updated.status === 'acknowledged_late' || updated.is_late;
    setState((s) => ({
      items: s.items.map((item) => (item.id === updated.id ? updated : item)),
      confirmation: { occurrenceId: updated.id, title: updated.title, late },
      offline: false,
    }));
    AccessibilityInfo.announceForAccessibility(`${updated.title}: kaydedildi. Teşekkürler.`);
    await clearOccurrenceNotification(updated.id).catch(() => {});
    void refreshToday();
    return true;
  } catch (e) {
    const occurrence = state.items.find((item) => item.id === occurrenceId);
    const message = ackErrorMessage(e, occurrence);
    setState((s) => ({
      ackErrors: { ...s.ackErrors, [occurrenceId]: message },
      offline: e instanceof ApiError && e.status === 0 ? true : s.offline,
    }));
    AccessibilityInfo.announceForAccessibility(message);
    if (e instanceof ApiError && e.status === 404) void refreshToday();
    return false;
  } finally {
    setState((s) => ({ pending: s.pending.filter((id) => id !== occurrenceId) }));
  }
}

export function dismissConfirmation() {
  setState({ confirmation: null });
}

/** Çıkışta bellekteki veriyi temizler (başka kullanıcı aynı cihazda görmesin). */
export function resetToday() {
  inFlight = null;
  lockScreenDetails = false;
  setState(initial);
}

export function useToday(): TodayState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state
  );
}

// --- Seçiciler ---

export function todaysItems(items: Occurrence[], now: Date): Occurrence[] {
  const start = startOfDay(now).getTime();
  const end = addDays(startOfDay(now), 1).getTime();
  return items.filter((item) => {
    const at = Date.parse(item.scheduled_at);
    return at >= start && at < end;
  });
}

/** Onay penceresi planlanan saatten 60 dk önce açılır (sunucu kuralıyla aynı). */
export const EARLY_WINDOW_MS = 60 * 60 * 1000;

export function canAcknowledgeNow(item: Occurrence, now: Date): boolean {
  if (item.status !== 'scheduled' && item.status !== 'missed') return false;
  return now.getTime() >= Date.parse(item.scheduled_at) - EARLY_WINDOW_MS;
}

/** Ana kartta gösterilecek oluşum: bugünün bekleyen ilk hatırlatması. */
export function currentItem(today: Occurrence[]): Occurrence | null {
  return today.find((item) => item.status === 'scheduled') ?? null;
}
