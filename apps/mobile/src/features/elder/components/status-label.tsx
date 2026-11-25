import { CircleAlert, CircleCheck, CircleSlash, Clock, type LucideIcon } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { spacing, typography } from '@/theme/tokens';

import { formatTime } from '../format';
import type { Occurrence } from '../types';

type StatusMeta = { icon: LucideIcon; text: string; color: string };

/** Durum her zaman simge + metinle anlatılır; renk yalnızca destekleyicidir. */
export function statusMeta(item: Occurrence): StatusMeta {
  switch (item.status) {
    case 'acknowledged':
      return {
        icon: CircleCheck,
        text: item.acknowledged_at ? `Tamamlandı · ${formatTime(item.acknowledged_at)}` : 'Tamamlandı',
        color: brand.success,
      };
    case 'acknowledged_late':
      return {
        icon: CircleCheck,
        text: item.acknowledged_at
          ? `Geç tamamlandı · ${formatTime(item.acknowledged_at)}`
          : 'Geç tamamlandı',
        color: brand.warning,
      };
    case 'missed':
      return { icon: CircleAlert, text: 'Kaçırıldı', color: brand.coralText };
    case 'cancelled':
      return { icon: CircleSlash, text: 'İptal edildi', color: brand.inkMuted };
    case 'scheduled':
    default:
      return { icon: Clock, text: `Bekliyor · ${formatTime(item.scheduled_at)}`, color: brand.petrol };
  }
}

export function StatusLabel({ item }: { item: Occurrence }) {
  const meta = statusMeta(item);
  return (
    <View style={styles.row}>
      <Icon name={meta.icon} color={meta.color} size={24} strokeWidth={2.2} />
      <Text style={[styles.text, { color: meta.color }]}>{meta.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  text: { ...typography.body, fontWeight: '600', flexShrink: 1 },
});
