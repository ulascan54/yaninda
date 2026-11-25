import { Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { brand } from '@/theme/colors';
import { radius, sizes, spacing, typography } from '@/theme/tokens';

import { Chip, commonStyles } from './common';

const COMMON_TIMES = ['07:00', '08:00', '09:00', '12:00', '13:00', '18:00', '19:00', '21:00', '22:00'];

const pad = (n: number) => String(n).padStart(2, '0');

export function parseTime(value: string): { h: number; m: number } {
  const [h, m] = value.split(':').map(Number);
  return { h: Number.isFinite(h) ? h : 8, m: Number.isFinite(m) ? m : 0 };
}

const toTime = (h: number, m: number) => `${pad(h)}:${pad(m)}`;

function Stepper({
  label,
  value,
  display,
  onIncrement,
  onDecrement,
}: {
  label: string;
  value: string;
  display: string;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') onIncrement();
        if (e.nativeEvent.actionName === 'decrement') onDecrement();
      }}
    >
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <Pressable
          onPress={onDecrement}
          accessibilityLabel={`${label} azalt`}
          style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
        >
          <Icon name={Minus} color={brand.petrol} size={28} strokeWidth={2.4} />
        </Pressable>
        <Text style={styles.value}>{display}</Text>
        <Pressable
          onPress={onIncrement}
          accessibilityLabel={`${label} artır`}
          style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
        >
          <Icon name={Plus} color={brand.petrol} size={28} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

/** 24 saatlik saat seçimi: sık kullanılan saatler + saat/dakika ayarı (dakika 5'er). */
export function TimePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { h, m } = parseTime(value);
  const nextMinute = (m - (m % 5) + 5) % 60;
  const prevMinute = m % 5 ? m - (m % 5) : (m + 55) % 60;
  return (
    <View style={styles.container}>
      <Text style={styles.big} accessibilityLabel={`Seçilen saat ${value}`}>
        {value}
      </Text>
      <View style={commonStyles.wrap}>
        {COMMON_TIMES.map((t) => (
          <Chip key={t} label={t} selected={t === value} onPress={() => onChange(t)} accessibilityLabel={`Saat ${t}`} />
        ))}
      </View>
      <View style={styles.steppers}>
        <Stepper
          label="Saat"
          value={pad(h)}
          display={pad(h)}
          onIncrement={() => onChange(toTime((h + 1) % 24, m))}
          onDecrement={() => onChange(toTime((h + 23) % 24, m))}
        />
        <Stepper
          label="Dakika"
          value={pad(m)}
          display={pad(m)}
          onIncrement={() => onChange(toTime(h, nextMinute))}
          onDecrement={() => onChange(toTime(h, prevMinute))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  big: { ...typography.display, color: brand.petrol, textAlign: 'center' },
  steppers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stepper: {
    flexGrow: 1,
    flexBasis: 150,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.control,
    backgroundColor: brand.petrolSoft,
  },
  stepperLabel: { ...typography.caption, color: brand.ink, fontWeight: '600', textAlign: 'center' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepButton: {
    width: sizes.minTouchTarget,
    height: sizes.minTouchTarget,
    borderRadius: radius.pill,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { ...typography.title, color: brand.ink, minWidth: 48, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
