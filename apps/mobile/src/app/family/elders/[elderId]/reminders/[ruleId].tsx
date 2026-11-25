import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@/components/ui/button';
import { deleteReminderRule, listReminderRules, updateReminderRule } from '@/features/family/api';
import { ErrorBlock, LoadingBlock, Muted } from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import { ReminderForm } from '@/features/family/components/reminder-form';
import type { ReminderRuleInput } from '@/features/family/types';
import {
  goHomeWithNotice,
  REVOKED_NOTICE,
  useApiQuery,
  useRedirectWhenLinkGone,
} from '@/features/family/use-api-query';
import { ApiError } from '@/lib/api';

export default function EditReminderScreen() {
  const { elderId, ruleId } = useLocalSearchParams<{ elderId: string; ruleId: string }>();
  // Sözleşmede tek kural getiren uç nokta yok; liste içinden bulunur.
  const query = useApiQuery(`rules:${elderId}`, () => listReminderRules(elderId));
  useRedirectWhenLinkGone(query.error);
  const [deleting, setDeleting] = useState(false);
  const rule = query.data?.find((r) => r.id === ruleId && r.active);

  function handleError(e: unknown, fallback: string) {
    if (e instanceof ApiError && e.status === 404) {
      goHomeWithNotice(REVOKED_NOTICE);
      return;
    }
    Alert.alert(fallback, e instanceof ApiError ? e.message : 'Lütfen tekrar deneyin.');
  }

  async function save(input: ReminderRuleInput) {
    try {
      await updateReminderRule(ruleId, input);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        goHomeWithNotice(REVOKED_NOTICE);
        return;
      }
      throw e; // Form, mesajı FormError ile gösterir
    }
    router.back();
  }

  function confirmDelete() {
    if (!rule) return;
    Alert.alert(
      'Hatırlatma silinsin mi?',
      `“${rule.title}” hatırlatması bundan sonra gelmez. Geçmiş kayıtlar korunur.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Sil', style: 'destructive', onPress: () => void remove() },
      ]
    );
  }

  async function remove() {
    setDeleting(true);
    try {
      await deleteReminderRule(ruleId);
      router.back();
    } catch (e) {
      handleError(e, 'Hatırlatma silinemedi');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <FamilyScreen>
      {query.loading ? <LoadingBlock label="Hatırlatma yükleniyor" /> : null}
      {query.error && !query.data && query.error.status !== 404 ? (
        <ErrorBlock error={query.error} onRetry={query.retry} />
      ) : null}
      {query.data && !rule ? (
        <>
          <Muted>Bu hatırlatma artık yok; silinmiş olabilir.</Muted>
          <Button variant="outline" label="Listeye dön" onPress={() => router.back()}>
            Listeye dön
          </Button>
        </>
      ) : null}
      {rule ? (
        <>
          <ReminderForm key={rule.id} initial={rule} submitLabel="Değişiklikleri kaydet" onSubmit={save} />
          <Muted>
            Değişiklikler yalnızca gelecekteki hatırlatmaları etkiler; geçmiş kayıtlar olduğu gibi kalır.
          </Muted>
          <Button
            variant="destructive"
            icon={Trash2}
            label="Hatırlatmayı sil"
            onPress={confirmDelete}
            loading={deleting}
            disabled={deleting}
          >
            Hatırlatmayı sil
          </Button>
        </>
      ) : null}
    </FamilyScreen>
  );
}
