import { useState } from 'react';

import { FormError, Lead } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { createLinkExistingCode } from '@/features/family/api';
import { CodeCard } from '@/features/family/components/code-card';
import { Muted } from '@/features/family/components/common';
import { FamilyScreen } from '@/features/family/components/family-screen';
import type { CreatedCode } from '@/features/family/types';
import { ApiError } from '@/lib/api';

/** Yanında'yı zaten kullanan bir yakına bağlanmak için bağlantı kodu (kind: link_existing). */
export default function LinkExistingElderScreen() {
  const [created, setCreated] = useState<CreatedCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function create() {
    setLoading(true);
    setError(null);
    try {
      setCreated(await createLinkExistingCode());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Bağlantı kodu oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  }

  const instructions =
    'Yakınınız kendi telefonunda Yanında uygulamasını açıp bu kodu girmeli ve bağlantıyı onaylamalıdır. ' +
    'Yakınınız onaylamadan hiçbir bilgisini göremezsiniz.';

  return (
    <FamilyScreen>
      <Lead>
        Yakınınız Yanında’yı zaten kullanıyorsa (ör. başka bir aile bireyi davet ettiyse) bir bağlantı
        kodu oluşturun. Yakınınız kodu kendi uygulamasında girip kabul ettiğinde ana ekranınızda görünür.
      </Lead>
      {created ? (
        <>
          <CodeCard
            heading="Bağlantı kodu"
            code={created.code}
            expiresAt={created.expires_at}
            instructions={instructions}
            shareMessage={`Yanında uygulamasını açıp şu bağlantı kodunu girer misin: ${created.code}`}
          />
          <Muted>Kod yalnızca bir kez kullanılabilir. Gerekirse yeni bir kod oluşturabilirsiniz.</Muted>
          <Button variant="outline" label="Yeni kod oluştur" onPress={create} loading={loading} disabled={loading}>
            Yeni kod oluştur
          </Button>
        </>
      ) : (
        <>
          <FormError message={error} />
          <Button size="lg" label="Bağlantı kodu oluştur" onPress={create} loading={loading} disabled={loading}>
            Bağlantı kodu oluştur
          </Button>
        </>
      )}
    </FamilyScreen>
  );
}
