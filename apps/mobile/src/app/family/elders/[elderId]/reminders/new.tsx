import { router, useLocalSearchParams } from 'expo-router';

import { createReminderRule } from '@/features/family/api';
import { FamilyScreen } from '@/features/family/components/family-screen';
import { ReminderForm } from '@/features/family/components/reminder-form';
import type { ReminderRuleInput } from '@/features/family/types';
import { goHomeWithNotice, REVOKED_NOTICE } from '@/features/family/use-api-query';
import { ApiError } from '@/lib/api';

export default function NewReminderScreen() {
  const { elderId } = useLocalSearchParams<{ elderId: string }>();

  async function save(input: ReminderRuleInput) {
    try {
      await createReminderRule(elderId, input);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        goHomeWithNotice(REVOKED_NOTICE);
        return;
      }
      throw e;
    }
    router.back();
  }

  return (
    <FamilyScreen>
      <ReminderForm submitLabel="Hatırlatmayı kaydet" onSubmit={save} />
    </FamilyScreen>
  );
}
