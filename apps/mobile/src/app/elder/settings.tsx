import { LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, Switch } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { updateMe } from '@/features/elder/api';
import { BackButton } from '@/features/elder/components/back-button';
import { CareLinksSection } from '@/features/elder/components/care-links-section';
import { ElderScreen } from '@/features/elder/components/elder-screen';
import { ExactAlarmCard } from '@/features/elder/components/exact-alarm-card';
import { NotificationPermissionCard } from '@/features/elder/components/notification-permission-card';
import { resetToday, setLockScreenDetails } from '@/features/elder/today-store';
import type { ElderUser } from '@/features/elder/types';
import { ApiError } from '@/lib/api';
import { cleanupDeviceBeforeSignOut } from '@/lib/device';
import { useAuth } from '@/providers/auth-provider';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

export default function ElderSettingsScreen() {
  const { user, signOut, reloadUser } = useAuth();
  const serverValue = (user as ElderUser | null)?.lock_screen_details ?? false;
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const lockScreenDetails = optimistic ?? serverValue;

  async function changeLockScreenDetails(value: boolean) {
    setOptimistic(value);
    setSaving(true);
    setError(null);
    try {
      const updated = await updateMe({ lock_screen_details: value });
      // Bildirim metinleri yeni tercihe göre hemen yeniden planlanır.
      setLockScreenDetails(updated.lock_screen_details ?? value);
      await reloadUser().catch(() => {});
    } catch (e) {
      setOptimistic(null); // Kaydedilemedi: anahtar eski konumuna döner.
      setError(
        e instanceof ApiError && e.status !== 0
          ? e.message
          : 'Bağlantı yok, ayar kaydedilemedi. Lütfen biraz sonra tekrar deneyin.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function doSignOut() {
    setSigningOut(true);
    try {
      // Önce cihaz kaydı silinir ve bu telefondaki hatırlatma bildirimleri kaldırılır
      // (access token hâlâ geçerliyken).
      await cleanupDeviceBeforeSignOut();
      resetToday();
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  function confirmSignOut() {
    // Yaşlı bireyin parolası yok: yeniden giriş için aileden yeni bir kod gerekir.
    Alert.alert(
      'Oturumu kapatmak istiyor musunuz?',
      'Bu telefonda hatırlatma bildirimi gelmez. Tekrar giriş yapmak için yakınınızdan yeni bir giriş kodu almanız gerekecek.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Oturumu kapat', style: 'destructive', onPress: () => void doSignOut() },
      ]
    );
  }

  return (
    <ElderScreen>
      <BackButton label="Bugün’e dön" />
      <Text style={styles.title} accessibilityRole="header">
        Ayarlar
      </Text>

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Bildirimler
        </Text>
        <NotificationPermissionCard compact />
        <ExactAlarmCard />
      </View>

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Gizlilik
        </Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel} nativeID="lock-screen-label">
              Kilit ekranında hatırlatma ayrıntılarını göster
            </Text>
            <Switch
              value={lockScreenDetails}
              onValueChange={(value) => void changeLockScreenDetails(value)}
              disabled={saving}
              trackColor={{ false: brand.line, true: brand.petrol }}
              thumbColor={brand.white}
              ios_backgroundColor={brand.line}
              accessibilityLabel="Kilit ekranında hatırlatma ayrıntılarını göster"
              accessibilityLabelledBy="lock-screen-label"
              accessibilityHint="Açarsanız bildirimde hatırlatmanın adı görünür."
            />
          </View>
          <Text style={styles.body}>
            {lockScreenDetails
              ? 'Açık: bildirimde hatırlatmanın adı görünür (ör. “Tansiyon ilacı · 08:00”). Telefonunuza bakan başka biri de bunu görebilir.'
              : 'Kapalı: bildirimde yalnızca “Bir hatırlatmanız var” yazar. Ayrıntıyı görmek için uygulamayı açarsınız.'}
          </Text>
          {error ? (
            <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {error}
            </Text>
          ) : null}
        </View>
      </View>

      <CareLinksSection />

      <View style={styles.section}>
        <Button
          variant="ghost"
          icon={LogOut}
          label="Oturumu kapat"
          onPress={confirmSignOut}
          loading={signingOut}
          disabled={signingOut}
        >
          Oturumu kapat
        </Button>
      </View>
    </ElderScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: brand.petrol },
  section: { gap: spacing.md },
  heading: { ...typography.action, color: brand.ink },
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchLabel: { ...typography.body, fontWeight: '600', color: brand.ink, flex: 1 },
  body: { ...typography.caption, color: brand.inkMuted },
  error: { ...typography.body, color: brand.danger, fontWeight: '600' },
});
