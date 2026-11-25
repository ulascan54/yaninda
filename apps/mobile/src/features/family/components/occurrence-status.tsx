import { Ban, Check, Clock, ClockAlert, Moon, Pill, Utensils, X, type LucideProps } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

import { formatTime, KIND_LABELS } from '../format';
import { tint } from '../palette';
import type { Occurrence, OccurrenceStatus, ReminderKind } from '../types';

export const KIND_ICONS: Record<ReminderKind, React.ComponentType<LucideProps>> = {
  meal: Utensils,
  medication: Pill,
  sleep: Moon,
};

type StatusView = {
  icon: React.ComponentType<LucideProps>;
  label: string;
  detail: string;
  fg: string;
  bg: string;
};

/**
 * Durum gösterimi (sözleşme Aşama 7): her zaman simge + metin.
 * Onay bir beyandır: "Tamamladım dedi" — ilacın alındığı doğrulanmaz.
 */
export function describeStatus(o: Occurrence): StatusView {
  const planned = formatTime(o.scheduled_at);
  const acked = formatTime(o.acknowledged_at);
  const map: Record<OccurrenceStatus, StatusView> = {
    scheduled: {
      icon: Clock,
      label: 'Bekleniyor',
      detail: `Saat ${planned}`,
      fg: brand.ink,
      bg: tint.neutral,
    },
    acknowledged: {
      icon: Check,
      label: 'Onaylandı',
      detail: acked ? `Tamamladım dedi · ${acked}` : 'Tamamladım dedi',
      fg: brand.success,
      bg: tint.success,
    },
    acknowledged_late: {
      icon: ClockAlert,
      label: acked ? `Geç onaylandı · ${acked}` : 'Geç onaylandı',
      detail: `Onay süresi ${formatTime(o.deadline_at)} saatinde dolmuştu`,
      fg: brand.warning,
      bg: tint.warning,
    },
    missed: {
      icon: X,
      label: 'Onaylanmadı',
      detail: `${formatTime(o.deadline_at)} saatine kadar onay gelmedi`,
      fg: brand.danger,
      bg: tint.danger,
    },
    cancelled: {
      icon: Ban,
      label: 'İptal',
      detail: 'Hatırlatma değiştirildi ya da silindi',
      fg: brand.inkMuted,
      bg: tint.neutral,
    },
  };
  return map[o.status] ?? map.scheduled;
}

/** Zaman çizelgesi satırı: saat, tür simgesi, başlık ve durum rozeti */
export function OccurrenceRow({ occurrence }: { occurrence: Occurrence }) {
  const s = describeStatus(occurrence);
  const time = formatTime(occurrence.scheduled_at);
  const kindLabel = KIND_LABELS[occurrence.kind] ?? '';
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${time}, ${kindLabel}: ${occurrence.title}. ${s.label}. ${s.detail}`}
    >
      <Text style={styles.time}>{time}</Text>
      <View style={styles.main}>
        <View style={styles.titleRow}>
          <Icon name={KIND_ICONS[occurrence.kind] ?? Clock} color={brand.petrol} size={22} />
          <Text style={styles.title}>{occurrence.title}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: s.bg }]}>
          <Icon name={s.icon} color={s.fg} size={20} strokeWidth={2.4} />
          <Text style={[styles.badgeText, { color: s.fg }]}>{s.label}</Text>
        </View>
        <Text style={styles.detail}>{s.detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: brand.line,
  },
  time: { ...typography.action, color: brand.ink, minWidth: 64 },
  main: { flex: 1, gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.body, color: brand.ink, fontWeight: '600', flex: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  badgeText: { ...typography.caption, fontWeight: '700' },
  detail: { ...typography.caption, color: brand.inkMuted },
});
