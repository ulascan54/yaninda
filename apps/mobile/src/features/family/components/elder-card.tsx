import { Check, ChevronRight, Clock, ClockAlert, X, type LucideProps } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

import { daysSince, formatDateTime } from '../format';
import type { CareLink, ElderStatus, TodaySummary } from '../types';
import { Note } from './common';

/** Sözleşme yakının cihaz durumunu `elder_status` ya da `elder_user` içinde verebilir. */
export function elderStatusOf(link: CareLink): ElderStatus {
  return {
    notifications_permission:
      link.elder_status?.notifications_permission ?? link.elder_user.notifications_permission ?? null,
    last_seen_at: link.elder_status?.last_seen_at ?? link.elder_user.last_seen_at ?? null,
  };
}

/** Yakının cihazıyla ilgili uyarılar (bildirim izni, uzun süre görülmeme). */
export function elderWarnings(link: CareLink, now = new Date()): string[] {
  const name = link.elder_user.display_name;
  const status = elderStatusOf(link);
  const warnings: string[] = [];
  if (status.notifications_permission === 'denied') {
    warnings.push(
      `${name} telefonunda Yanında bildirimlerine izin vermemiş. Hatırlatmalar telefonunda görünmeyebilir.`
    );
  } else if (status.notifications_permission !== 'granted') {
    warnings.push(
      `${name} telefonunda bildirim izni henüz verilmemiş görünüyor. Hatırlatmalar görünmeyebilir.`
    );
  }
  const days = daysSince(status.last_seen_at, now);
  if (days !== null && days >= 2) {
    warnings.push(
      `${name} ${days} gündür uygulamayı açmadı (son görülme: ${formatDateTime(status.last_seen_at)}).`
    );
  }
  return warnings;
}

const SUMMARY_ITEMS: {
  key: keyof Omit<TodaySummary, 'total'>;
  icon: React.ComponentType<LucideProps>;
  text: string;
  color: string;
}[] = [
  { key: 'acknowledged', icon: Check, text: 'onaylandı', color: brand.success },
  { key: 'acknowledged_late', icon: ClockAlert, text: 'geç onaylandı', color: brand.warning },
  { key: 'missed', icon: X, text: 'onaylanmadı', color: brand.danger },
  { key: 'pending', icon: Clock, text: 'bekleniyor', color: brand.ink },
];

export function summaryText(summary: TodaySummary): string {
  if (summary.total === 0) return 'Bugün için hatırlatma yok.';
  return SUMMARY_ITEMS.filter((i) => summary[i.key] > 0)
    .map((i) => `${summary[i.key]} ${i.text}`)
    .join(', ');
}

/** Bugünün özetini simge + sayı + metin olarak gösterir. */
export function TodaySummaryView({ summary }: { summary: TodaySummary }) {
  if (summary.total === 0) {
    return <Text style={styles.muted}>Bugün için hatırlatma yok.</Text>;
  }
  return (
    <View style={styles.summary}>
      {SUMMARY_ITEMS.filter((i) => summary[i.key] > 0).map((i) => (
        <View key={i.key} style={styles.summaryItem}>
          <Icon name={i.icon} color={i.color} size={22} strokeWidth={2.4} />
          <Text style={[styles.summaryText, { color: i.color }]}>
            {summary[i.key]} {i.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Ana ekrandaki yakın kartı */
export function ElderCard({
  link,
  summary,
  todayError,
  onPress,
}: {
  link: CareLink;
  summary: TodaySummary | null;
  todayError: boolean;
  onPress: () => void;
}) {
  const name = link.elder_user.display_name;
  const warnings = elderWarnings(link);
  const summaryLabel = summary
    ? `Bugün: ${summaryText(summary)}`
    : todayError
      ? 'Bugünün özeti alınamadı.'
      : '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${summaryLabel} ${warnings.join(' ')} Ayrıntılar için dokunun.`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.header}>
        <Text style={styles.name}>{name}</Text>
        <Icon name={ChevronRight} color={brand.inkMuted} size={28} />
      </View>
      <Text style={styles.label}>Bugün</Text>
      {summary ? (
        <TodaySummaryView summary={summary} />
      ) : (
        <Text style={styles.muted}>{todayError ? 'Bugünün özeti alınamadı.' : 'Yükleniyor…'}</Text>
      )}
      {warnings.map((w) => (
        <Note key={w} tone="warning">
          {w}
        </Note>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  pressed: { opacity: 0.75 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.title, color: brand.petrol, flex: 1 },
  label: { ...typography.caption, color: brand.inkMuted, fontWeight: '600' },
  muted: { ...typography.caption, color: brand.inkMuted },
  summary: { gap: spacing.xs },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summaryText: { ...typography.body, fontWeight: '600' },
});
