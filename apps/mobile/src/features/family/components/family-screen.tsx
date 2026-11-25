import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brand } from '@/theme/colors';
import { sizes, spacing } from '@/theme/tokens';

type FamilyScreenProps = {
  children: React.ReactNode;
  /** Stack başlığı görünüyorsa üst güvenli alan başlığa aittir. Varsayılan: true */
  withHeader?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
};

/**
 * Aile ekranlarının ortak kabı: `Screen` ile aynı ölçüler, ek olarak aşağı çekerek yenileme
 * ve başlıklı ekranlarda üst boşluğun tekrarlanmaması.
 */
export function FamilyScreen({
  children,
  withHeader = true,
  refreshing = false,
  onRefresh,
}: FamilyScreenProps) {
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={withHeader ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={brand.petrol}
                colors={[brand.petrol]}
                title="Yenileniyor"
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
    paddingVertical: spacing.lg,
    gap: spacing.lg,
  },
});
