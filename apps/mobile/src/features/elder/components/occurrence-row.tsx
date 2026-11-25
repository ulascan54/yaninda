import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

import { formatTime, KIND_META } from '../format';
import type { Occurrence } from '../types';
import { StatusLabel, statusMeta } from './status-label';

type OccurrenceRowProps = {
  item: Occurrence;
  pending: boolean;
  error?: string;
  onAcknowledge: (id: string) => void;
};

/** Bugünün listesindeki tek satır. Kaçırılanlar için "Şimdi tamamladım" sunulur (geç onay). */
export function OccurrenceRow({ item, pending, error, onAcknowledge }: OccurrenceRowProps) {
  const kind = KIND_META[item.kind];
  const status = statusMeta(item);
  const missed = item.status === 'missed';

  return (
    <View style={[styles.card, item.status === 'cancelled' && styles.cancelled]}>
      <View
        style={styles.header}
        accessible
        accessibilityLabel={`${formatTime(item.scheduled_at)}, ${kind.label}: ${item.title}. ${status.text}.`}
      >
        <View style={styles.iconCircle}>
          <Icon name={kind.icon} color={brand.petrol} size={26} strokeWidth={2.2} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.time}>{formatTime(item.scheduled_at)}</Text>
          <Text style={styles.title}>{item.title}</Text>
          {item.note ? <Text style={styles.note}>{item.note}</Text> : null}
          <StatusLabel item={item} />
        </View>
      </View>

      {missed ? (
        <>
          {error ? (
            <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {error}
            </Text>
          ) : null}
          <Button
            variant="outline"
            label={`${item.title}: şimdi tamamladım`}
            accessibilityHint="Geç tamamlandı olarak kaydedilir ve yakınlarınız görür."
            onPress={() => onAcknowledge(item.id)}
            loading={pending}
            disabled={pending}
          >
            Şimdi tamamladım
          </Button>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  cancelled: { opacity: 0.85 },
  header: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brand.petrolSoft,
  },
  texts: { flex: 1, gap: spacing.xs },
  time: { ...typography.caption, color: brand.inkMuted, fontWeight: '600' },
  title: { ...typography.action, color: brand.ink },
  note: { ...typography.body, color: brand.inkMuted },
  error: { ...typography.body, color: brand.danger, fontWeight: '600' },
});
