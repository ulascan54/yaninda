import { ChevronRight, CircleAlert, Info, TriangleAlert, type LucideProps } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { ApiError } from '@/lib/api';
import { brand } from '@/theme/colors';
import { radius, sizes, spacing, typography } from '@/theme/tokens';

import { tint } from '../palette';

/** Kart: radius 20, ince kenarlık, beyaz zemin */
export function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.sectionTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

/** İlk yükleme göstergesi */
export function LoadingBlock({ label = 'Yükleniyor' }: { label?: string }) {
  return (
    <View style={styles.loading} accessible accessibilityLabel={label}>
      <ActivityIndicator size="large" color={brand.petrol} />
      <Text style={styles.muted}>{label}…</Text>
    </View>
  );
}

/** Hata + yeniden deneme */
export function ErrorBlock({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <Card>
      <View style={styles.row}>
        <Icon name={CircleAlert} color={brand.danger} size={26} />
        <Text style={[styles.body, styles.flex]} accessibilityRole="alert">
          {error.message}
        </Text>
      </View>
      <Button variant="outline" label="Tekrar dene" onPress={onRetry}>
        Tekrar dene
      </Button>
    </Card>
  );
}

type NoteTone = 'info' | 'warning' | 'danger';

const NOTE_STYLE: Record<NoteTone, { icon: React.ComponentType<LucideProps>; bg: string; fg: string }> = {
  info: { icon: Info, bg: tint.info, fg: brand.petrol },
  warning: { icon: TriangleAlert, bg: tint.warning, fg: brand.warning },
  danger: { icon: CircleAlert, bg: tint.danger, fg: brand.danger },
};

/** Simgeli kısa bilgi/uyarı satırı (renk tek başına anlam taşımaz: simge + metin). */
export function Note({
  tone = 'info',
  children,
  action,
}: {
  tone?: NoteTone;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const s = NOTE_STYLE[tone];
  return (
    <View style={[styles.note, { backgroundColor: s.bg }]}>
      <View style={styles.row}>
        <Icon name={s.icon} color={s.fg} size={24} />
        <Text style={[styles.noteText, styles.flex]}>{children}</Text>
      </View>
      {action}
    </View>
  );
}

/** Başka bir ekrana giden büyük satır (simge + başlık + açıklama + ok) */
export function NavRow({
  icon,
  title,
  subtitle,
  onPress,
  accessibilityLabel,
  tone = 'default',
}: {
  icon: React.ComponentType<LucideProps>;
  title: string;
  subtitle?: string;
  onPress: () => void;
  accessibilityLabel?: string;
  tone?: 'default' | 'danger';
}) {
  const fg = tone === 'danger' ? brand.danger : brand.petrol;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}. ${subtitle}` : title)}
      style={({ pressed }) => [styles.card, styles.navRow, pressed && styles.pressed]}
    >
      <Icon name={icon} color={fg} size={28} />
      <View style={styles.flex}>
        <Text style={[styles.navTitle, tone === 'danger' && { color: brand.danger }]}>{title}</Text>
        {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
      </View>
      <Icon name={ChevronRight} color={brand.inkMuted} size={24} />
    </Pressable>
  );
}

/** Seçilebilir küçük düğme (filtre, gün seçimi vb.) */
export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.chipSelected : styles.chipIdle,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? brand.white : brand.ink }]}>
        {selected ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

export const commonStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  body: { ...typography.body, color: brand.ink },
  flex: { flex: 1 },
});

const styles = StyleSheet.create({
  ...commonStyles,
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  sectionTitle: { ...typography.action, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
  loading: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  note: { gap: spacing.md, padding: spacing.md, borderRadius: radius.control },
  noteText: { ...typography.caption, color: brand.ink },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.minTouchTarget,
    paddingVertical: spacing.md,
  },
  navTitle: { ...typography.action, color: brand.ink },
  pressed: { opacity: 0.7 },
  chip: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipIdle: { backgroundColor: brand.white, borderColor: brand.line },
  chipSelected: { backgroundColor: brand.petrol, borderColor: brand.petrol },
  chipText: { ...typography.caption, fontWeight: '600' },
});
