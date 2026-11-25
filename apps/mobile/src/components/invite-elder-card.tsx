import { useState } from 'react';
import { Share, StyleSheet } from 'react-native';

import { FormError } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/text-field';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { api, ApiError } from '@/lib/api';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

type CreatedInvite = { code: string; elder_display_name: string; expires_at: string };

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Aile bireyi yakını için tek kullanımlık davet kodu üretir ve paylaşır. */
export function InviteElderCard() {
  const [name, setName] = useState('');
  const [invite, setInvite] = useState<CreatedInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function create() {
    if (!name.trim()) {
      setError('Lütfen yakınınızın adını yazın.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setInvite(
        await api<CreatedInvite>('/elder-invites', {
          method: 'POST',
          body: { elder_display_name: name.trim() },
        })
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Davet kodu oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  }

  if (invite) {
    const message =
      `Yanında uygulamasını açın, “Davet kodum var” seçeneğine dokunun ve şu kodu yazın: ${invite.code}`;
    return (
      <View style={styles.card}>
        <Text style={styles.heading}>{invite.elder_display_name} için davet kodu</Text>
        <Text
          style={styles.code}
          selectable
          accessibilityLabel={`Davet kodu: ${invite.code.split('').join(' ')}`}
        >
          {invite.code}
        </Text>
        <Text style={styles.muted}>
          Kod tek kullanımlıktır ve {formatExpiry(invite.expires_at)} tarihine kadar geçerlidir.
          Yakınınız kodu kendi telefonunda girip daveti kabul etmelidir.
        </Text>
        <Button label="Kodu paylaş" onPress={() => Share.share({ message })}>
          Kodu paylaş
        </Button>
        <Button
          variant="ghost"
          label="Yeni davet oluştur"
          onPress={() => {
            setInvite(null);
            setName('');
          }}
        >
          Yeni davet oluştur
        </Button>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Yakınınızı davet edin</Text>
      <Text style={styles.muted}>
        Bir davet kodu oluşturun. Yakınınız bu kodu kendi telefonunda girerek parolasız giriş yapar.
      </Text>
      <TextField label="Yakınınızın adı" value={name} onChangeText={setName} placeholder="Ör. Fatma Teyze" />
      <FormError message={error} />
      <Button label="Davet kodu oluştur" onPress={create} loading={loading} disabled={loading}>
        Davet kodu oluştur
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  heading: { ...typography.action, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
  code: {
    fontSize: 40,
    lineHeight: 48,
    fontWeight: '700',
    letterSpacing: 4,
    color: brand.petrol,
    textAlign: 'center',
    paddingVertical: spacing.sm,
    backgroundColor: brand.petrolSoft,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
});
