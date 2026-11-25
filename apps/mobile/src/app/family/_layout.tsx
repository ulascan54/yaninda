import { Stack } from 'expo-router';

import { useDeviceRegistration } from '@/lib/device';
import { configureNotificationHandler } from '@/lib/notifications';
import { brand } from '@/theme/colors';

configureNotificationHandler();

/**
 * Aile alanı: sade bir ana liste + üst üste açılan ekranlar (sekme yok).
 * Alt ekranlarda geri düğmeli başlık görünür; ana ekran kendi büyük başlığını çizer.
 */
export default function FamilyLayout() {
  // Aile bireyinin cihazı da kaydedilir (gecikme bildirimleri bu cihazlara gönderilir).
  useDeviceRegistration();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: 'Geri',
        headerTintColor: brand.petrol,
        headerStyle: { backgroundColor: brand.cream },
        headerTitleStyle: { color: brand.ink, fontSize: 20, fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: brand.cream },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="invite" options={{ title: 'Yakınınızı davet edin' }} />
      <Stack.Screen name="link-existing" options={{ title: 'Mevcut bir yakını ekle' }} />
      <Stack.Screen name="notifications" options={{ title: 'Gönderilen bildirimler' }} />
      <Stack.Screen name="settings" options={{ title: 'Ayarlar' }} />
      <Stack.Screen name="elders/[elderId]/index" options={{ title: '' }} />
      <Stack.Screen name="elders/[elderId]/login-code" options={{ title: 'Yeni cihaz için giriş' }} />
      <Stack.Screen name="elders/[elderId]/history" options={{ title: 'Geçmiş' }} />
      <Stack.Screen name="elders/[elderId]/reminders/index" options={{ title: 'Hatırlatmalar' }} />
      <Stack.Screen name="elders/[elderId]/reminders/new" options={{ title: 'Yeni hatırlatma' }} />
      <Stack.Screen name="elders/[elderId]/reminders/[ruleId]" options={{ title: 'Hatırlatmayı düzenle' }} />
    </Stack>
  );
}
