import { router, useFocusEffect } from 'expo-router';
import { Link2, UserMinus, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { View } from '@/components/ui/view';
import { ApiError } from '@/lib/api';
import { brand } from '@/theme/colors';
import { radius, spacing, typography } from '@/theme/tokens';

import { fetchCareLinks, removeCareLink } from '../api';
import { formatDate } from '../format';
import type { CareLink } from '../types';

/** "Beni takip eden aile bireyleri": liste, kaldırma ve bağlantı kodu girişi. */
export function CareLinksSection() {
  const [links, setLinks] = useState<CareLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchCareLinks().then(
      (result) => {
        setLinks(result);
        setError(null);
      },
      (e: unknown) => setError(e instanceof ApiError ? e.message : 'Liste yüklenemedi.')
    );
  }, []);

  useFocusEffect(load);

  async function remove(link: CareLink) {
    setRemoving(link.id);
    setError(null);
    try {
      await removeCareLink(link.id);
      setLinks((current) => current?.filter((item) => item.id !== link.id) ?? null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Kaldırılamadı. Lütfen tekrar deneyin.');
    } finally {
      setRemoving(null);
    }
  }

  function confirmRemove(link: CareLink) {
    const name = link.family_user.display_name;
    Alert.alert(
      `${name} kaldırılsın mı?`,
      `${name} artık hatırlatmalarınızı ve “Tamamladım” bilgilerinizi göremeyecek, sizin için hatırlatma ekleyemeyecek. Tekrar bağlanmak için yeni bir bağlantı kodu gerekir.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Kaldır', style: 'destructive', onPress: () => void remove(link) },
      ]
    );
  }

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        Beni takip eden aile bireyleri
      </Text>
      <Text style={styles.muted}>
        Bu kişiler hatırlatmalarınızı ve “Tamamladım” deyip demediğinizi görebilir.
      </Text>

      {error ? (
        <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          {error}
        </Text>
      ) : null}

      {links === null && !error ? <Text style={styles.muted}>Yükleniyor…</Text> : null}

      {links?.length === 0 ? (
        <Text style={styles.body}>Şu an sizi takip eden kimse yok.</Text>
      ) : null}

      {links?.map((link) => (
        <View key={link.id} style={styles.card}>
          <View
            style={styles.row}
            accessible
            accessibilityLabel={`${link.family_user.display_name}, ${formatDate(link.consented_at ?? link.created_at)} tarihinden beri`}
          >
            <Icon name={Users} color={brand.petrol} size={28} strokeWidth={2.2} />
            <View style={styles.texts}>
              <Text style={styles.name}>{link.family_user.display_name}</Text>
              <Text style={styles.muted}>
                {formatDate(link.consented_at ?? link.created_at)} tarihinden beri
              </Text>
            </View>
          </View>
          <Button
            variant="outline"
            icon={UserMinus}
            label={`${link.family_user.display_name} kişisini kaldır`}
            onPress={() => confirmRemove(link)}
            loading={removing === link.id}
            disabled={removing !== null}
          >
            Kaldır
          </Button>
        </View>
      ))}

      <Button
        variant="secondary"
        icon={Link2}
        label="Bir aile bireyinin bağlantı kodu var"
        accessibilityHint="Kodu girip kimin bağlanmak istediğini görürsünüz; onayınız olmadan bağlanmaz."
        onPress={() => router.push('/elder/link-code')}
      >
        Bir aile bireyinin bağlantı kodu var
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  heading: { ...typography.action, color: brand.ink },
  body: { ...typography.body, color: brand.ink },
  muted: { ...typography.caption, color: brand.inkMuted },
  error: { ...typography.body, color: brand.danger, fontWeight: '600' },
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  texts: { flex: 1, gap: spacing.xs },
  name: { ...typography.action, color: brand.ink },
});
