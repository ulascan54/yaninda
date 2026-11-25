import { AlarmClock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { Button } from '@/components/ui/button';
import { canScheduleExactAlarms, requestExactAlarms } from '@/lib/notifications';

import { resyncNotifications } from '../today-store';
import { Notice } from './notice';

/**
 * Yalnızca Android: "Alarmlar ve hatırlatıcılar" izni yoksa bildirimler birkaç dakika gecikebilir.
 * Android 14+ yeni kurulumlarda bu izin varsayılan olarak kapalıdır.
 */
export function ExactAlarmCard() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const check = () => {
      canScheduleExactAlarms().then(setAllowed, () => setAllowed(true));
    };
    check();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') check();
    });
    return () => subscription.remove();
  }, []);

  if (Platform.OS !== 'android' || allowed !== false) return null;

  async function allow() {
    try {
      if (await requestExactAlarms()) {
        setAllowed(true);
        await resyncNotifications();
      }
    } catch {
      // Kullanıcı ayarlardan döndüğünde AppState kontrolü durumu günceller.
    }
  }

  return (
    <Notice
      icon={AlarmClock}
      tone="warning"
      title="Tam saatinde hatırlatma"
      footer={
        <Button
          variant="outline"
          label="Alarm iznini aç"
          accessibilityHint="Telefonun 'Alarmlar ve hatırlatıcılar' ayarı açılır."
          onPress={() => void allow()}
        >
          Alarm iznini aç
        </Button>
      }
    >
      Telefonunuz şu an hatırlatmaları birkaç dakika gecikmeyle gösterebilir. Tam saatinde gelmesi
      için “Alarmlar ve hatırlatıcılar” iznini açın.
    </Notice>
  );
}
