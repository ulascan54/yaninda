import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { FormError, Lead } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { createDeviceLoginCode } from '@/features/family/api';
import { CodeCard } from '@/features/family/components/code-card';
import { Muted } from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import type { CreatedCode } from '@/features/family/types';
import { goHomeWithNotice, REVOKED_NOTICE } from '@/features/family/use-api-query';
import { ApiError } from '@/lib/api';

/** Yakının yeni cihazda yeniden giriş yapması için tek kullanımlık kod (kind: device_login). */
export default function LoginCodeScreen() {
  const { elderId, name } = useLocalSearchParams<{ elderId: string; name?: string }>();
  const elderName = name || 'Yakınınız';
  const [created, setCreated] = useState<CreatedCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function create() {
    setLoading(true);
    setError(null);
    try {
      setCreated(await createDeviceLoginCode(elderId));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        goHomeWithNotice(REVOKED_NOTICE);
        return;
      }
      setError(e instanceof ApiError ? e.message : 'Giriş kodu oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <FamilyScreen>
      <Lead>
        {elderName} yeni bir telefona geçtiyse ya da oturumu kapandıysa bu kodla yeniden giriş yapabilir.
        Yeni hesap açılmaz; hatırlatmalar ve geçmiş aynen kalır.
      </Lead>
      {created ? (
        <>
          <CodeCard
            heading={`${elderName} için giriş kodu`}
            code={created.code}
            expiresAt={created.expires_at}
            instructions="Yeni telefonda Yanında uygulamasını açıp “Davet kodum var” seçeneğine dokunun ve bu kodu yazın."
            shareMessage={`Yanında uygulamasını açıp “Davet kodum var” seçeneğine dokun ve şu kodu yaz: ${created.code}`}
          />
          <Muted>Kodu yalnızca yakınınızla paylaşın.</Muted>
        </>
      ) : (
        <>
          <FormError message={error} />
          <Button size="lg" label="Giriş kodu oluştur" onPress={create} loading={loading} disabled={loading}>
            Giriş kodu oluştur
          </Button>
        </>
      )}
    </FamilyScreen>
  );
}
