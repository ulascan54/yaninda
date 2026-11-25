import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Lead } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { listReminderRules } from '@/features/family/api';
import { ErrorBlock, LoadingBlock, Muted } from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import { KIND_ICONS } from '@/features/family/components/occurrence-status';
import { formatWeekdays, KIND_LABELS } from '@/features/family/format';
import type { ReminderRule } from '@/features/family/types';
import { useApiQuery, useRedirectWhenLinkGone } from '@/features/family/use-api-query';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

function RuleCard({ rule, onPress }: { rule: ReminderRule; onPress: () => void }) {
  const time = rule.local_time.slice(0, 5);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${KIND_LABELS[rule.kind]}: ${rule.title}, saat ${time}, ${formatWeekdays(
        rule.weekdays,
        true
      )}, onay süresi ${rule.ack_window_minutes} dakika. Düzenlemek için dokunun.`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Icon name={KIND_ICONS[rule.kind]} color={brand.petrol} size={32} />
      <View style={styles.main}>
        <Text style={styles.time}>{time}</Text>
        <Text style={styles.title}>{rule.title}</Text>
        <Text style={styles.muted}>
          {KIND_LABELS[rule.kind]} · {formatWeekdays(rule.weekdays)} · onay süresi {rule.ack_window_minutes} dk
        </Text>
        {rule.note ? <Text style={styles.muted}>Not: {rule.note}</Text> : null}
      </View>
      <Icon name={ChevronRight} color={brand.inkMuted} size={24} />
    </Pressable>
  );
}

export default function RemindersScreen() {
  const { elderId, name } = useLocalSearchParams<{ elderId: string; name?: string }>();
  const query = useApiQuery(`rules:${elderId}`, () => listReminderRules(elderId));
  useRedirectWhenLinkGone(query.error);

  const rules = (query.data ?? [])
    .filter((r) => r.active)
    .sort((a, b) => a.local_time.localeCompare(b.local_time));

  const goNew = () =>
    router.push({ pathname: '/family/elders/[elderId]/reminders/new', params: { elderId, name } });

  return (
    <FamilyScreen refreshing={query.refreshing} onRefresh={query.refresh}>
      <Lead>
        {name ? `${name} için` : 'Yakınınız için'} hatırlatmalar. Her hatırlatma seçtiğiniz günlerde, tek bir
        saatte gelir.
      </Lead>
      <Button size="lg" icon={Plus} label="Yeni hatırlatma ekle" onPress={goNew}>
        Yeni hatırlatma ekle
      </Button>

      {query.loading ? <LoadingBlock label="Hatırlatmalar yükleniyor" /> : null}
      {query.error && !query.data && query.error.status !== 404 ? (
        <ErrorBlock error={query.error} onRetry={query.retry} />
      ) : null}
      {query.data && rules.length === 0 ? (
        <Muted>Henüz hatırlatma yok. Örneğin kahvaltı, ilaç ya da uyku saati için bir hatırlatma ekleyin.</Muted>
      ) : null}

      <View style={styles.list}>
        {rules.map((rule) => (
          <RuleCard
            key={rule.id}
            rule={rule}
            onPress={() =>
              router.push({
                pathname: '/family/elders/[elderId]/reminders/[ruleId]',
                params: { elderId, ruleId: rule.id, name },
              })
            }
          />
        ))}
      </View>
    </FamilyScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  pressed: { opacity: 0.75 },
  main: { flex: 1, gap: spacing.xs },
  time: { ...typography.title, color: brand.petrol },
  title: { ...typography.action, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
});
