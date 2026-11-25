import { Image } from 'expo-image';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiStatusCard } from '@/components/api-status-card';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { sizes, spacing, typography } from '@/theme/tokens';

const logo = require('@/assets/images/logo.png');

export default function WelcomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Image
            source={logo}
            style={styles.logo}
            contentFit="contain"
            accessible
            accessibilityRole="image"
            accessibilityLabel="Yanında logosu: birbirine sarılan iki figür ve aralarında bir kalp"
          />
          <Text variant="heading" style={styles.title}>
            Yanında
          </Text>
          <Text style={styles.slogan}>Sevdiklerin için, her gün yanında.</Text>
        </View>

        <ApiStatusCard />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: brand.cream },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.xxl,
  },
  hero: { alignItems: 'center', gap: spacing.md },
  logo: { width: 200, height: 200 },
  title: { ...typography.display, color: brand.petrol },
  slogan: { ...typography.body, fontSize: 21, lineHeight: 29, color: brand.ink, textAlign: 'center' },
});
