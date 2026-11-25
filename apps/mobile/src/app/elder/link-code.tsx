import { router } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { FormError } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/text-field';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { acceptLinkCode, previewInviteCode } from '@/features/elder/api';
import { BackButton } from '@/features/elder/components/back-button';
import { ElderScreen } from '@/features/elder/components/elder-screen';
import { Notice } from '@/features/elder/components/notice';
import type { InvitePreview } from '@/features/elder/types';
import { ApiError } from '@/lib/api';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return 'Bağlantı yok. İnternet bağlantınızı kontrol edip tekrar deneyin.';
    if (e.status === 404) return 'Bu kod bulunamadı ya da süresi dolmuş. Yakınınızdan yeni bir kod isteyin.';
    return e.message;
  }
  return fallback;
}

/**
 * Mevcut yaşlı bireye ikinci bir aile bireyinin bağlanması: kod → kimin bağlanmak istediğini
 * gösteren önizleme → açık rıza → `POST /elder-invites/accept-link`.
 */
export default function ElderLinkCodeScreen() {
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [acceptedName, setAcceptedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function check() {
    if (code.replace(/[^a-z0-9]/gi, '').length < 8) {
      setError('Bağlantı kodu 8 karakterden oluşur. Örnek: ABCD-EFGH');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await previewInviteCode(code);
      if (result.kind && result.kind !== 'link_existing') {
        setError(
          'Bu kod bir aile bağlantı kodu değil. Yakınınızdan “mevcut hesaba bağlanma” kodu isteyin.'
        );
        return;
      }
      setPreview(result);
    } catch (e) {
      setError(errorMessage(e, 'Kod kontrol edilemedi.'));
    } finally {
      setLoading(false);
    }
  }

  async function accept() {
    if (!preview) return;
    setLoading(true);
    setError(null);
    try {
      const link = await acceptLinkCode(code);
      setAcceptedName(link.family_user?.display_name ?? preview.inviter_display_name);
    } catch (e) {
      setError(errorMessage(e, 'Bağlantı kabul edilemedi.'));
    } finally {
      setLoading(false);
    }
  }

  if (acceptedName) {
    return (
      <ElderScreen>
        <Notice icon={CircleCheck} tone="success" title="Bağlantı kuruldu" live="polite">
          {acceptedName} artık hatırlatmalarınızı ve “Tamamladım” bilgilerinizi görebilir. Bu izni
          Ayarlar’dan istediğiniz zaman kaldırabilirsiniz.
        </Notice>
        <Button size="lg" label="Ayarlara dön" onPress={() => router.back()}>
          Ayarlara dön
        </Button>
      </ElderScreen>
    );
  }

  if (preview) {
    const name = preview.inviter_display_name;
    return (
      <ElderScreen>
        <Text style={styles.title} accessibilityRole="header">
          Bağlantı isteği
        </Text>
        <View style={styles.card}>
          <Text style={styles.cardText}>
            <Text style={styles.strong}>{name}</Text> sizi Yanında’da takip etmek istiyor.
          </Text>
        </View>
        <Text style={styles.body}>
          Kabul ederseniz {name}; hatırlatmalarınızı, “Tamamladım” deyip demediğinizi ve
          hatırlatmanın kaçırıldığını görebilir, sizin için hatırlatma ekleyebilir. Bu izni
          Ayarlar’dan istediğiniz zaman kaldırabilirsiniz.
        </Text>
        <Text style={styles.muted}>Bu kişiyi tanımıyorsanız kabul etmeyin.</Text>
        <FormError message={error} />
        <Button size="lg" label={`${name} bağlantısını kabul ediyorum`} onPress={accept} loading={loading} disabled={loading}>
          Kabul ediyorum
        </Button>
        <Button
          variant="outline"
          label="Kabul etme"
          onPress={() => {
            setPreview(null);
            setCode('');
            setError(null);
          }}
          disabled={loading}
        >
          Kabul etme
        </Button>
      </ElderScreen>
    );
  }

  return (
    <ElderScreen>
      <BackButton label="Ayarlara dön" />
      <Text style={styles.title} accessibilityRole="header">
        Bağlantı kodunu girin
      </Text>
      <Text style={styles.body}>
        Sizi takip etmek isteyen aile bireyinin verdiği 8 karakterlik kodu yazın. Kodu girdikten
        sonra kimin bağlanmak istediğini görecek, sonra karar vereceksiniz.
      </Text>
      <TextField
        label="Bağlantı kodu"
        value={code}
        onChangeText={setCode}
        placeholder="ABCD-EFGH"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={12}
        inputStyle={styles.codeInput}
        onSubmitEditing={check}
      />
      <FormError message={error} />
      <Button size="lg" label="Devam" onPress={check} loading={loading} disabled={loading}>
        Devam
      </Button>
    </ElderScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: brand.petrol },
  body: { ...typography.body, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  cardText: { ...typography.body, color: brand.ink },
  strong: { fontWeight: '700', color: brand.petrol },
  codeInput: { fontSize: 24, letterSpacing: 2, fontWeight: '600' },
});
