import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

import { formatTime, KIND_META } from '../format';
import { canAcknowledgeNow, EARLY_WINDOW_MS } from '../today-store';
import type { Occurrence } from '../types';

type CurrentReminderCardProps = {
  item: Occurrence;
  now: Date;
  pending: boolean;
  error?: string;
  onAcknowledge: (id: string) => void;
};

/** Sıradaki / şu anki hatırlatma: büyük kart ve belirgin "Tamamladım" düğmesi. */
export function CurrentReminderCard({ item, now, pending, error, onAcknowledge }: CurrentReminderCardProps) {
  const kind = KIND_META[item.kind];
  const time = formatTime(item.scheduled_at);
  const due = now.getTime() >= Date.parse(item.scheduled_at);
  const ackOpen = canAcknowledgeNow(item, now);

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>{due ? 'Şimdi' : 'Sıradaki hatırlatma'}</Text>
      <View
        style={styles.header}
        accessible
        accessibilityLabel={`${kind.label}, saat ${time}: ${item.title}.${item.note ? ` ${item.note}` : ''}`}
      >
        <View style={styles.iconCircle}>
          <Icon name={kind.icon} color={brand.petrol} size={40} strokeWidth={2.2} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.time}>{time}</Text>
          <Text style={styles.kind}>{kind.label}</Text>
        </View>
      </View>
      <Text style={styles.title}>{item.title}</Text>
      {item.note ? <Text style={styles.note}>{item.note}</Text> : null}

      {error ? (
        <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          {error}
        </Text>
      ) : null}

      {ackOpen ? (
        <Button
          size="lg"
          label={`${item.title}: tamamladım`}
          accessibilityHint="Yakınlarınız bu hatırlatmayı tamamladığınızı görür."
          onPress={() => onAcknowledge(item.id)}
          loading={pending}
          disabled={pending}
          style={styles.button}
          textStyle={styles.buttonText}
        >
          Tamamladım
        </Button>
      ) : (
        <Text style={styles.waiting}>
          Saatine {Math.round(EARLY_WINDOW_MS / 60000)} dakika kala burada “Tamamladım” düğmesi
          görünecek.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 2,
    borderColor: brand.petrol,
  },
  eyebrow: { ...typography.caption, color: brand.petrol, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brand.petrolSoft,
  },
  texts: { flex: 1 },
  time: { fontSize: 40, lineHeight: 48, fontWeight: '700', color: brand.ink },
  kind: { ...typography.body, color: brand.inkMuted, fontWeight: '600' },
  title: { ...typography.title, color: brand.ink },
  note: { ...typography.body, color: brand.ink },
  error: { ...typography.body, color: brand.danger, fontWeight: '600' },
  button: { width: '100%', minHeight: 72 },
  buttonText: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  waiting: { ...typography.body, color: brand.inkMuted },
});
