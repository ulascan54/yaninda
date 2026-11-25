import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { ApiStatusCard } from '@/components/api-status-card';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { brand } from '@/theme/colors';
import { spacing, typography } from '@/theme/tokens';

const logo = require('@/assets/images/logo.png');

export default function WelcomeScreen() {
  return (
    <Screen centered>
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

      <View style={styles.actions}>
        <Button size="lg" label="Davet kodum var" onPress={() => router.push('/invite')}>
          Davet kodum var
        </Button>
        <Button
          size="lg"
          variant="outline"
          label="Aile bireyi olarak giriş yap"
          onPress={() => router.push('/sign-in')}
        >
          Aile bireyi olarak giriş yap
        </Button>
        <Button variant="link" label="Yeni aile hesabı oluştur" onPress={() => router.push('/register')}>
          Yeni aile hesabı oluştur
        </Button>
      </View>

      {/* Yalnızca geliştirme sırasında: backend bağlantısını gösterir */}
      {__DEV__ ? <ApiStatusCard /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.md },
  logo: { width: 160, height: 160 },
  title: { ...typography.display, color: brand.petrol },
  slogan: { ...typography.body, fontSize: 21, lineHeight: 29, color: brand.ink, textAlign: 'center' },
  actions: { gap: spacing.md, alignSelf: 'stretch' },
});
