import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

type Tone = 'info' | 'warning' | 'success' | 'danger';

const TONES: Record<Tone, { background: string; border: string; color: string }> = {
  info: { background: brand.petrolSoft, border: brand.line, color: brand.petrol },
  warning: { background: '#FFF6E5', border: '#EBD3A6', color: brand.warning },
  success: { background: '#EAF5EE', border: '#BFDCCB', color: brand.success },
  danger: { background: '#FDECEA', border: '#F2C4BF', color: brand.danger },
};

type NoticeProps = {
  icon: LucideIcon;
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  /** Ekran okuyucuya duyurulsun mu (hata/teyit için) */
  live?: 'polite' | 'assertive';
  footer?: ReactNode;
};

/** Simge + metinle durum bildirimi (renk tek başına anlam taşımaz). */
export function Notice({ icon, tone = 'info', title, children, live, footer }: NoticeProps) {
  const colors = TONES[tone];
  return (
    <View
      style={[styles.box, { backgroundColor: colors.background, borderColor: colors.border }]}
      accessibilityLiveRegion={live}
      accessibilityRole={live === 'assertive' ? 'alert' : undefined}
    >
      <View style={styles.row}>
        <Icon name={icon} color={colors.color} size={28} strokeWidth={2.2} />
        <View style={styles.texts}>
          {title ? <Text style={[styles.title, { color: colors.color }]}>{title}</Text> : null}
          {children ? <Text style={styles.body}>{children}</Text> : null}
        </View>
      </View>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  texts: { flex: 1, gap: spacing.xs, backgroundColor: 'transparent' },
  title: { ...typography.action },
  body: { ...typography.body, color: brand.ink },
});
