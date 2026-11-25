import { CircleAlert, CircleCheck, CircleX, LoaderCircle } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { type ApiHealth, useApiHealth } from '@/hooks/useApiHealth';
import { brand } from '@/theme/colors';
import { radius, spacing } from '@/theme/tokens';

// Durumlar yalnızca renkle değil; simge + metinle de anlatılır.
const STATUS_COPY: Record<ApiHealth, { label: string; icon: typeof CircleCheck; color: string }> = {
  checking: { label: 'Sunucu kontrol ediliyor…', icon: LoaderCircle, color: brand.inkMuted },
  ok: { label: 'Sunucu ve veritabanı çalışıyor', icon: CircleCheck, color: brand.success },
  'database-unavailable': {
    label: 'Sunucu çalışıyor, veritabanına ulaşılamıyor',
    icon: CircleAlert,
    color: brand.warning,
  },
  unreachable: { label: 'Sunucuya ulaşılamıyor', icon: CircleX, color: brand.danger },
};

/** Geliştirme ortamı doğrulaması: mobil uygulamanın backend'e ulaşıp ulaşamadığını gösterir. */
export function ApiStatusCard() {
  const { status, refresh, apiUrl } = useApiHealth();
  const copy = STATUS_COPY[status];

  return (
    <View style={styles.card}>
      <View
        style={styles.row}
        accessible
        accessibilityRole="summary"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`Bağlantı durumu: ${copy.label}`}
      >
        <Icon name={copy.icon} size={28} color={copy.color} />
        <Text style={styles.label}>{copy.label}</Text>
      </View>
      <Text variant="caption" style={styles.url} selectable>
        {apiUrl}
      </Text>
      {status !== 'ok' && status !== 'checking' ? (
        // BNA UI: görünen metin `children`, `label` ise yalnızca ekran okuyucu etiketidir.
        <Button
          variant="outline"
          label="Tekrar dene"
          onPress={refresh}
          accessibilityHint="Sunucu bağlantısını yeniden kontrol eder"
        >
          Tekrar dene
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: brand.line,
    backgroundColor: brand.white,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1, color: brand.ink },
  url: { color: brand.inkMuted },
});
