import { Share2 } from 'lucide-react-native';
import { Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

import { formatDateTime } from '../format';

/** Tek kullanımlık kodu büyük gösterir ve paylaşma düğmesi sunar. */
export function CodeCard({
  heading,
  code,
  expiresAt,
  instructions,
  shareMessage,
}: {
  heading: string;
  code: string;
  expiresAt: string;
  instructions: string;
  shareMessage: string;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header">
        {heading}
      </Text>
      <Text
        style={styles.code}
        selectable
        accessibilityLabel={`Kod: ${code.split('').join(' ')}`}
      >
        {code}
      </Text>
      <Text style={styles.muted}>
        Kod tek kullanımlıktır ve {formatDateTime(expiresAt)} tarihine kadar geçerlidir.
      </Text>
      <Text style={styles.body}>{instructions}</Text>
      <Button icon={Share2} label="Kodu paylaş" onPress={() => Share.share({ message: shareMessage })}>
        Kodu paylaş
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  heading: { ...typography.action, color: brand.ink },
  body: { ...typography.body, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
  code: {
    fontSize: 40,
    lineHeight: 48,
    fontWeight: '700',
    letterSpacing: 4,
    color: brand.petrol,
    textAlign: 'center',
    paddingVertical: spacing.sm,
    backgroundColor: brand.petrolSoft,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
});
