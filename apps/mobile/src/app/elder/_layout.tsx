import { Stack } from 'expo-router';

import { useElderSession } from '@/features/elder/use-elder-session';
import { configureNotificationHandler } from '@/lib/notifications';
import { brand } from '@/theme/colors';

// Ön plan bildirim davranışı mümkün olan en erken anda kurulur
// (bildirimle soğuk açılışta ilk bildirim de doğru gösterilsin).
configureNotificationHandler();

export default function ElderLayout() {
  // Liste yenileme + yerel bildirim eşitleme + bildirim eylemleri + cihaz kaydı.
  useElderSession();

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: brand.cream } }} />
  );
}
