import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/text-field';
import { Text } from '@/components/ui/text';
import { ApiError } from '@/lib/api';
import { brand } from '@/theme/colors';
import { radius, sizes, spacing, typography } from '@/theme/tokens';

import { deviceTimezone, ISO_WEEKDAYS, KIND_DEFAULT_TITLES, KIND_LABELS } from '../format';
import type { ReminderKind, ReminderRule, ReminderRuleInput } from '../types';
import { Chip, commonStyles, Muted, SectionTitle } from './common';
import { KIND_ICONS } from './occurrence-status';
import { TimePicker } from './time-picker';

const KINDS: ReminderKind[] = ['meal', 'medication', 'sleep'];
const ACK_WINDOWS = [15, 30, 60, 120];
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const TITLE_MAX = 80;
const NOTE_MAX = 300;

function ackLabel(minutes: number): string {
  return minutes < 60 ? `${minutes} dk` : `${minutes / 60} saat`;
}

type Props = {
  initial?: ReminderRule;
  submitLabel: string;
  onSubmit: (input: ReminderRuleInput) => Promise<void>;
};

/** Hatırlatma kuralı oluşturma/düzenleme formu. */
export function ReminderForm({ initial, submitLabel, onSubmit }: Props) {
  const [kind, setKind] = useState<ReminderKind>(initial?.kind ?? 'meal');
  const [title, setTitle] = useState(initial?.title ?? KIND_DEFAULT_TITLES.meal);
  const [note, setNote] = useState(initial?.note ?? '');
  const [time, setTime] = useState(initial?.local_time.slice(0, 5) ?? '08:00');
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? ALL_DAYS);
  const [ackWindow, setAckWindow] = useState(initial?.ack_window_minutes ?? 30);
  const timezone = initial?.timezone ?? deviceTimezone();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Mevcut kayıttaki bir onay süresi seçeneklerde yoksa yine de gösterilir.
  const ackOptions = ACK_WINDOWS.includes(ackWindow)
    ? ACK_WINDOWS
    : [...ACK_WINDOWS, ackWindow].sort((a, b) => a - b);

  function chooseKind(next: ReminderKind) {
    // Başlık boşsa ya da önceki türün varsayılanıysa yeni türün varsayılanı yazılır.
    const trimmed = title.trim();
    if (!trimmed || trimmed === KIND_DEFAULT_TITLES[kind]) setTitle(KIND_DEFAULT_TITLES[next]);
    setKind(next);
  }

  function toggleDay(day: number) {
    setWeekdays((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b)
    );
  }

  function validate(): string | null {
    const t = title.trim();
    if (!t) return 'Lütfen hatırlatma için bir başlık yazın.';
    if (t.length > TITLE_MAX) return `Başlık en fazla ${TITLE_MAX} karakter olabilir.`;
    if (note.trim().length > NOTE_MAX) return `Not en fazla ${NOTE_MAX} karakter olabilir.`;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'Lütfen geçerli bir saat seçin.';
    if (weekdays.length === 0) return 'Lütfen en az bir gün seçin.';
    return null;
  }

  async function submit() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        kind,
        title: title.trim(),
        note: note.trim() ? note.trim() : null,
        local_time: time,
        weekdays: [...weekdays].sort((a, b) => a - b),
        timezone,
        ack_window_minutes: ackWindow,
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Hatırlatma kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      setSaving(false);
    }
  }

  const everyDay = weekdays.length === 7;

  return (
    <View style={styles.form}>
      <SectionTitle>Tür</SectionTitle>
      <View style={styles.kinds}>
        {KINDS.map((k) => {
          const selected = k === kind;
          return (
            <Pressable
              key={k}
              onPress={() => chooseKind(k)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={KIND_LABELS[k]}
              style={({ pressed }) => [
                styles.kindCard,
                selected && styles.kindSelected,
                pressed && styles.pressed,
              ]}
            >
              <Icon name={KIND_ICONS[k]} color={selected ? brand.white : brand.petrol} size={32} />
              <Text style={[styles.kindText, selected && { color: brand.white }]}>
                {selected ? '✓ ' : ''}
                {KIND_LABELS[k]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextField
        label="Başlık"
        value={title}
        onChangeText={setTitle}
        maxLength={TITLE_MAX}
        placeholder="Ör. Tansiyon ilacı"
      />
      <TextField
        label="Not (isteğe bağlı)"
        value={note}
        onChangeText={setNote}
        maxLength={NOTE_MAX}
        type="textarea"
        rows={3}
        placeholder="Ör. Tok karnına, bir bardak suyla"
      />

      <SectionTitle>Saat</SectionTitle>
      <TimePicker value={time} onChange={setTime} />

      <SectionTitle>Günler</SectionTitle>
      <View style={commonStyles.wrap}>
        <Chip
          label="Her gün"
          selected={everyDay}
          onPress={() => setWeekdays(everyDay ? [] : ALL_DAYS)}
        />
        {ISO_WEEKDAYS.map((d) => (
          <Chip
            key={d.value}
            label={d.short}
            accessibilityLabel={d.long}
            selected={weekdays.includes(d.value)}
            onPress={() => toggleDay(d.value)}
          />
        ))}
      </View>

      <SectionTitle>Onay bekleme süresi</SectionTitle>
      <Muted>Bu süre içinde onay gelmezse size bildirim gönderilir.</Muted>
      <View style={commonStyles.wrap}>
        {ackOptions.map((m) => (
          <Chip
            key={m}
            label={ackLabel(m)}
            accessibilityLabel={m < 60 ? `${m} dakika` : `${m / 60} saat`}
            selected={m === ackWindow}
            onPress={() => setAckWindow(m)}
          />
        ))}
      </View>

      <Muted>Saat dilimi: {timezone}</Muted>

      <FormError message={error} />
      <Button size="lg" label={submitLabel} onPress={submit} loading={saving} disabled={saving}>
        {submitLabel}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kindCard: {
    flexGrow: 1,
    flexBasis: 96,
    minHeight: sizes.minTouchTarget * 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 2,
    borderColor: brand.line,
    backgroundColor: brand.white,
  },
  kindSelected: { backgroundColor: brand.petrol, borderColor: brand.petrol },
  kindText: { ...typography.action, color: brand.ink },
  pressed: { opacity: 0.75 },
});
