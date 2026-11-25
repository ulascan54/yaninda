import { router } from 'expo-router';
import { CircleAlert, Info, Settings, WifiOff } from 'lucide-react-native';
import { RefreshControl, StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { AckConfirmation } from '@/features/elder/components/ack-confirmation';
import { CurrentReminderCard } from '@/features/elder/components/current-reminder-card';
import { ElderScreen } from '@/features/elder/components/elder-screen';
import { Notice } from '@/features/elder/components/notice';
import { NotificationPermissionCard } from '@/features/elder/components/notification-permission-card';
import { OccurrenceRow } from '@/features/elder/components/occurrence-row';
import { formatTime, formatToday, greeting } from '@/features/elder/format';
import {
  acknowledge,
  currentItem,
  dismissConfirmation,
  refreshToday,
  todaysItems,
  useToday,
} from '@/features/elder/today-store';
import { useNow } from '@/features/elder/use-now';
import { useAuth } from '@/providers/auth-provider';
import { brand } from '@/theme/colors';
import { spacing, typography } from '@/theme/tokens';

/** Yaşlı birey ana ekranı: "Bugün". */
export default function ElderTodayScreen() {
  const { user } = useAuth();
  const now = useNow();
  const today = useToday();

  const items = todaysItems(today.items, now);
  const current = currentItem(items);
  const rest = items.filter((item) => item.id !== current?.id);
  const refreshing = today.loading && today.loaded;

  function onAcknowledge(id: string) {
    void acknowledge(id);
  }

  return (
    <ElderScreen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refreshToday()}
          tintColor={brand.petrol}
          colors={[brand.petrol]}
          title="Yenileniyor"
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.greeting} accessibilityRole="header">
          {greeting(now)}, {user?.display_name}
        </Text>
        <Text style={styles.date}>Bugün {formatToday(now)}</Text>
      </View>

      {today.offline ? (
        <Notice icon={WifiOff} tone="warning" title="Bağlantı yok" live="polite">
          {today.updatedAt
            ? `Saat ${formatTime(new Date(today.updatedAt))} itibarıyla son alınan liste gösteriliyor. Bağlantı gelince liste kendiliğinden yenilenir.`
            : 'Hatırlatmalarınız alınamadı. İnternet bağlantınızı kontrol edip ekranı aşağı çekerek yenileyin.'}
        </Notice>
      ) : null}

      {today.error ? (
        <Notice
          icon={CircleAlert}
          tone="danger"
          title="Liste yüklenemedi"
          live="polite"
          footer={
            <Button variant="outline" label="Tekrar dene" onPress={() => void refreshToday()}>
              Tekrar dene
            </Button>
          }
        >
          {today.error}
        </Notice>
      ) : null}

      {today.confirmation ? (
        <AckConfirmation
          title={today.confirmation.title}
          late={today.confirmation.late}
          onClose={dismissConfirmation}
        />
      ) : null}

      {!today.loaded && today.loading ? (
        <View style={styles.loading} accessible accessibilityLabel="Hatırlatmalar yükleniyor">
          <Spinner size="lg" />
          <Text style={styles.muted}>Hatırlatmalarınız yükleniyor…</Text>
        </View>
      ) : null}

      {current ? (
        <CurrentReminderCard
          item={current}
          now={now}
          pending={today.pending.includes(current.id)}
          error={today.ackErrors[current.id]}
          onAcknowledge={onAcknowledge}
        />
      ) : today.loaded ? (
        <Notice icon={Info} title={items.length ? 'Bugün bekleyen hatırlatma yok' : 'Bugün için hatırlatma yok'}>
          {items.length
            ? 'Bugünkü hatırlatmalarınızın hepsi geçti. Yeni bir hatırlatma olursa burada görünecek.'
            : 'Yakınınız bir hatırlatma eklediğinde burada görünecek.'}
        </Notice>
      ) : null}

      <NotificationPermissionCard />

      {rest.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Bugünün listesi
          </Text>
          {rest.map((item) => (
            <OccurrenceRow
              key={item.id}
              item={item}
              pending={today.pending.includes(item.id)}
              error={today.ackErrors[item.id]}
              onAcknowledge={onAcknowledge}
            />
          ))}
        </View>
      ) : null}

      <Button
        variant="outline"
        icon={Settings}
        label="Ayarlar"
        accessibilityHint="Bildirimler, gizlilik ve sizi takip eden aile bireyleri"
        onPress={() => router.push('/elder/settings')}
      >
        Ayarlar
      </Button>
    </ElderScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  greeting: { ...typography.title, color: brand.petrol },
  date: { ...typography.body, color: brand.ink },
  loading: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  muted: { ...typography.body, color: brand.inkMuted },
  section: { gap: spacing.md },
  sectionTitle: { ...typography.action, color: brand.ink },
});
