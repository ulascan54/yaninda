import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { brand } from '@/theme/colors';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { status, user } = useAuth();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  if (status === 'loading') return null; // Açılış ekranı görünmeye devam eder

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: brand.cream },
        animation: 'fade',
      }}
    >
      {/* Oturum yoksa: karşılama, giriş, kayıt ve davet kodu ekranları */}
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="index" />
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="register" />
        <Stack.Screen name="invite" />
      </Stack.Protected>

      {/* Rol başına ayrı alan; kullanıcı yalnızca kendi rolünün ekranlarına erişebilir */}
      <Stack.Protected guard={user?.role === 'family'}>
        <Stack.Screen name="family" />
      </Stack.Protected>
      <Stack.Protected guard={user?.role === 'elder'}>
        <Stack.Screen name="elder" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
