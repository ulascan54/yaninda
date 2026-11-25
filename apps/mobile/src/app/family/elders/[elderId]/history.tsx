import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Lead } from '@/components/screen';
import { listElderOccurrences } from '@/features/family/api';
import {
  Card,
  Chip,
  commonStyles,
  ErrorBlock,
  LoadingBlock,
  Muted,
  Note,
  SectionTitle,
} from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import { OccurrenceRow } from '@/features/family/components/occurrence-status';
import { formatDayHeading } from '@/features/family/format';
import type { Occurrence } from '@/features/family/types';
import { useApiQuery, useRedirectWhenLinkGone } from '@/features/family/use-api-query';

type Filter = 'all' | 'missed' | 'late';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'missed', label: 'Onaylanmayanlar' },
  { value: 'late', label: 'Geç onaylananlar' },
];

/** Sözleşme: en fazla 31 günlük aralık */
const RANGES = [7, 14, 30];

function rangeFor(days: number): { from: Date; to: Date } {
  const to = new Date();
  to.setHours(24, 0, 0, 0); // yarın 00:00 (bugün dahil)
  const from = new Date(to);
  from.setDate(to.getDate() - days);
  return { from, to };
}

function groupByDay(items: Occurrence[]): { day: string; items: Occurrence[] }[] {
  const map = new Map<string, Occurrence[]>();
  for (const o of items) {
    const list = map.get(o.local_date) ?? [];
    list.push(o);
    map.set(o.local_date, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => b.localeCompare(a)) // yeni gün üstte
    .map(([day, list]) => ({
      day,
      items: list.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)),
    }));
}

export default function HistoryScreen() {
  const { elderId, name } = useLocalSearchParams<{ elderId: string; name?: string }>();
  const [days, setDays] = useState(7);
  const [filter, setFilter] = useState<Filter>('all');
  const query = useApiQuery(`history:${elderId}:${days}`, () => {
    const { from, to } = rangeFor(days);
    return listElderOccurrences(elderId, from, to);
  });
  useRedirectWhenLinkGone(query.error);

  const all = query.data ?? [];
  const filtered = all.filter((o) =>
    filter === 'missed'
      ? o.status === 'missed'
      : filter === 'late'
        ? o.status === 'acknowledged_late'
        : true
  );
  const groups = groupByDay(filtered);
  const missedCount = all.filter((o) => o.status === 'missed').length;
  const lateCount = all.filter((o) => o.status === 'acknowledged_late').length;

  return (
    <FamilyScreen refreshing={query.refreshing} onRefresh={query.refresh}>
      <Lead>
        {name ? `${name} için` : 'Yakınınız için'} son {days} günün hatırlatmaları.
      </Lead>

      <View style={commonStyles.wrap}>
        {RANGES.map((r) => (
          <Chip
            key={r}
            label={`Son ${r} gün`}
            selected={r === days}
            onPress={() => setDays(r)}
          />
        ))}
      </View>
      <View style={commonStyles.wrap}>
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            label={
              f.value === 'missed' && query.data
                ? `${f.label} (${missedCount})`
                : f.value === 'late' && query.data
                  ? `${f.label} (${lateCount})`
                  : f.label
            }
            selected={f.value === filter}
            onPress={() => setFilter(f.value)}
          />
        ))}
      </View>

      <Note tone="info">“Onaylandı”, yakınınızın “Tamamladım” dediği anlamına gelir; uygulama bunu doğrulamaz.</Note>

      {query.loading ? <LoadingBlock label="Geçmiş yükleniyor" /> : null}
      {query.error && !query.data && query.error.status !== 404 ? (
        <ErrorBlock error={query.error} onRetry={query.retry} />
      ) : null}
      {query.data && groups.length === 0 ? (
        <Muted>
          {filter === 'all'
            ? 'Bu aralıkta kayıt yok.'
            : filter === 'missed'
              ? 'Bu aralıkta onaylanmayan hatırlatma yok.'
              : 'Bu aralıkta geç onaylanan hatırlatma yok.'}
        </Muted>
      ) : null}

      {groups.map((g) => (
        <Card key={g.day}>
          <SectionTitle>{formatDayHeading(g.day)}</SectionTitle>
          <View>
            {g.items.map((o) => (
              <OccurrenceRow key={o.id} occurrence={o} />
            ))}
          </View>
        </Card>
      ))}
    </FamilyScreen>
  );
}
