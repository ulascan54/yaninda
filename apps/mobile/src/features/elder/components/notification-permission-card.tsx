import { BellOff, BellRing } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { View } from '@/components/ui/view';
import {
  openNotificationSettings,
  requestNotificationPermission,
  useNotificationPermission,
} from '@/lib/notifications';
import { spacing } from '@/theme/tokens';

import { resyncNotifications } from '../today-store';
import { Notice } from './notice';

/**
 * İzin öncesi açıklama: sistem penceresi yalnızca kullanıcı nedenini okuyup "İzin ver"e
 * dokunduğunda açılır. Reddedildiyse uygulama ayarlarına yönlendirir.
 * `compact`: Ayarlar ekranında her zaman görünen kısa durum satırı.
 */
export function NotificationPermissionCard({ compact = false }: { compact?: boolean }) {
  const permission = useNotificationPermission();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      if ((await requestNotificationPermission()) === 'granted') await resyncNotifications();
    } finally {
      setBusy(false);
    }
  }

  if (permission === null) return null;

  if (permission === 'granted') {
    if (!compact) return null;
    return (
      <Notice icon={BellRing} tone="success" title="Bildirimler açık">
        Hatırlatma saatlerinde telefonunuz sesli bildirim gösterir. Telefon sessizdeyse veya
        Rahatsız Etmeyin açıksa ses çıkmayabilir.
      </Notice>
    );
  }

  if (permission === 'undetermined') {
    if (hidden && !compact) return null;
    return (
      <Notice
        icon={BellRing}
        title="Hatırlatmaları kaçırmayın"
        footer={
          <View style={styles.actions}>
            <Button
              label="Bildirimlere izin ver"
              accessibilityHint="Telefonunuz izin isteyen bir pencere gösterir."
              onPress={ask}
              loading={busy}
              disabled={busy}
            >
              Bildirimlere izin ver
            </Button>
            {!compact ? (
              <Button variant="ghost" label="Şimdi değil" onPress={() => setHidden(true)}>
                Şimdi değil
              </Button>
            ) : null}
          </View>
        }
      >
        Yemek, ilaç ve uyku saatlerinde telefonunuz sesli bir bildirim göstersin. Bunun için
        telefonunuz bir kez izin isteyecek.
      </Notice>
    );
  }

  return (
    <Notice
      icon={BellOff}
      tone="warning"
      title="Bildirimler kapalı"
      footer={
        <Button
          variant="outline"
          label="Telefon ayarlarını aç"
          accessibilityHint="Yanında uygulamasının ayarları açılır. Bildirimler'i açıp geri dönün."
          onPress={() => void openNotificationSettings()}
        >
          Telefon ayarlarını aç
        </Button>
      }
    >
      Hatırlatma saatlerinde bildirim gelmeyecek. Açmak için telefon ayarlarında Yanında’ya
      bildirim izni verin.
    </Notice>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
});
