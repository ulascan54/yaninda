import { useState } from 'react';

import { FormError, Lead } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/text-field';
import { updateMyDisplayName } from '@/features/family/api';
import { Card, Muted, Note, SectionTitle } from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';

const NAME_MAX = 80;

export default function FamilySettingsScreen() {
  const { user, reloadUser } = useAuth();
  const [name, setName] = useState(user?.display_name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Lütfen adınızı yazın.');
      return;
    }
    if (trimmed.length > NAME_MAX) {
      setError(`Ad en fazla ${NAME_MAX} karakter olabilir.`);
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await updateMyDisplayName(trimmed);
      await reloadUser();
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Adınız kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <FamilyScreen>
      <Card>
        <SectionTitle>Adınız</SectionTitle>
        <Lead>Yakınlarınız sizi bu adla görür.</Lead>
        <TextField
          label="Görünen ad"
          value={name}
          onChangeText={(v) => {
            setName(v);
            setSaved(false);
          }}
          maxLength={NAME_MAX}
          autoComplete="name"
          textContentType="name"
          returnKeyType="done"
          onSubmitEditing={save}
        />
        <FormError message={error} />
        {saved ? <Note tone="info">Adınız kaydedildi.</Note> : null}
        <Button label="Adı kaydet" onPress={save} loading={saving} disabled={saving}>
          Adı kaydet
        </Button>
      </Card>
      {user?.email ? <Muted>Hesap e-postası: {user.email}</Muted> : null}
    </FamilyScreen>
  );
}
