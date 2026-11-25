import { CircleCheck, CircleX, Clock, Send, type LucideProps } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Lead } from '@/components/screen';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { listMyNotifications } from '@/features/family/api';
import { Card, ErrorBlock, LoadingBlock, Muted } from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import { formatDateTime, formatTime } from '@/features/family/format';
import { tint } from '@/features/family/palette';
import type { DeliveryStatus, FamilyNotification } from '@/features/family/types';
import { useApiQuery } from '@/features/family/use-api-query';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

// Sağlayıcı durumları dürüstçe gösterilir: "teslim edildi" diye bir durum yoktur.
const DELIVERY_VIEW: Record<
  DeliveryStatus,
  { icon: React.ComponentType<LucideProps>; label: string; fg: string; bg: string }
> = {
  pending: { icon: Clock, label: 'Bekliyor', fg: brand.ink, bg: tint.neutral },
  accepted_by_provider: {
    icon: Send,
    label: 'Gönderim sağlayıcısına iletildi',
    fg: brand.petrol,
    bg: tint.info,
  },
  provider_confirmed: { icon: CircleCheck, label: 'Sağlayıcı onayladı', fg: brand.success, bg: tint.success },
  failed: { icon: CircleX, label: 'Gönderilemedi', fg: brand.danger, bg: tint.danger },
};

const RANK: Record<DeliveryStatus, number> = {
  provider_confirmed: 3,
  accepted_by_provider: 2,
  pending: 1,
  failed: 0,
};

/** Cihazlardan en ileri durumu seçer; hiç cihaz yoksa kaydın kendi durumuna bakar. */
function overallStatus(n: FamilyNotification): DeliveryStatus {
  const deliveries = n.deliveries ?? [];
  if (deliveries.length === 0) return n.status === 'failed' ? 'failed' : 'pending';
  return deliveries.reduce<DeliveryStatus>(
    (best, d) => ((RANK[d.status] ?? 0) > RANK[best] ? d.status : best),
    deliveries.some((d) => d.status === 'pending') ? 'pending' : 'failed'
  );
}

function describe(n: FamilyNotification): { heading: string; body: string } {
  const elder = n.elder_user?.display_name ?? 'Yakınınız';
  const title = n.occurrence?.title ?? 'hatırlatma';
  const time = formatTime(n.occurrence?.scheduled_at);
  if (n.title || n.body) return { heading: n.title ?? '', body: n.body ?? '' };
  if (n.kind === 'late_ack') {
    return { heading: `${elder} geç onayladı`, body: `${time} ${title} hatırlatması geç onaylandı.` };
  }
  return { heading: `${elder} henüz onaylamadı`, body: `${time} ${title} hatırlatması onay bekliyordu.` };
}

function NotificationItem({ n }: { n: FamilyNotification }) {
  const status = DELIVERY_VIEW[overallStatus(n)];
  const { heading, body } = describe(n);
  const deliveries = n.deliveries ?? [];
  return (
    <Card>
      <View
        accessible
        accessibilityLabel={`${heading}. ${body}. ${formatDateTime(n.created_at)}. Durum: ${status.label}`}
        style={styles.item}
      >
        <Text style={styles.heading}>{heading}</Text>
        {body ? <Text style={styles.body}>{body}</Text> : null}
        <Text style={styles.muted}>{formatDateTime(n.created_at)}</Text>
        <View style={[styles.badge, { backgroundColor: status.bg }]}>
          <Icon name={status.icon} color={status.fg} size={20} strokeWidth={2.4} />
          <Text style={[styles.badgeText, { color: status.fg }]}>{status.label}</Text>
        </View>
        {deliveries.length > 1 ? (
          <Text style={styles.muted}>
            {deliveries.length} cihaz:{' '}
            {deliveries.map((d) => DELIVERY_VIEW[d.status]?.label ?? d.status).join(', ')}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

export default function NotificationsScreen() {
  const query = useApiQuery('my-notifications', () => listMyNotifications(50));
  const items = query.data ?? [];
  return (
    <FamilyScreen refreshing={query.refreshing} onRefresh={query.refresh}>
      <Lead>
        Yakınınız bir hatırlatmayı zamanında onaylamadığında size bildirim gönderilir. Burada gönderimin hangi
        aşamaya ulaştığını görürsünüz.
      </Lead>
      <Muted>
        “Sağlayıcı onayladı”, bildirimin Apple ya da Google’a ulaştığını gösterir; telefonunuzda görüntülendiğini
        kesin olarak bilemeyiz.
      </Muted>
      {query.loading ? <LoadingBlock label="Bildirimler yükleniyor" /> : null}
      {query.error && !query.data ? <ErrorBlock error={query.error} onRetry={query.retry} /> : null}
      {query.data && items.length === 0 ? <Muted>Henüz size gönderilmiş bir bildirim yok.</Muted> : null}
      {items.map((n) => (
        <NotificationItem key={n.id} n={n} />
      ))}
    </FamilyScreen>
  );
}

const styles = StyleSheet.create({
  item: { gap: spacing.sm },
  heading: { ...typography.action, color: brand.ink },
  body: { ...typography.body, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  badgeText: { ...typography.caption, fontWeight: '700' },
});
