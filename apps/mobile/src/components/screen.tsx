import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { brand } from '@/theme/colors';
import { sizes, spacing, typography } from '@/theme/tokens';

type ScreenProps = {
  children: React.ReactNode;
  /** true: içerik dikeyde ortalanır (karşılama gibi kısa ekranlar) */
  centered?: boolean;
};

/** Ortak ekran kabı: güvenli alan, kaydırma, klavye ve en fazla içerik genişliği. */
export function Screen({ children, centered = false }: ScreenProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.content, centered && styles.centered]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function ScreenTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text variant="heading" style={styles.title}>
      {children}
    </Text>
  );
}

export function Lead({ children }: { children: React.ReactNode }) {
  return <Text style={styles.lead}>{children}</Text>;
}

/** Form hatası: ekran okuyucuya hemen duyurulur. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: brand.cream },
  content: {
    flexGrow: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.lg,
  },
  centered: { justifyContent: 'center' },
  title: { ...typography.title, color: brand.petrol },
  lead: { ...typography.body, color: brand.ink },
  error: { ...typography.body, color: brand.danger, fontWeight: '600' },
});
