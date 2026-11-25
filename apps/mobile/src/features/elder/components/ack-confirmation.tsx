import { CircleCheck } from 'lucide-react-native';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { motion } from '@/theme/tokens';

import { Notice } from './notice';

type AckConfirmationProps = {
  title: string;
  late: boolean;
  onClose: () => void;
};

/**
 * Onaydan sonra sakin teyit: simge + metin, kısa bir solma (sistemde "Hareketi azalt" açıksa
 * animasyonsuz). Konfeti, ünlem yağmuru veya çocuklaştırıcı dil yok.
 */
export function AckConfirmation({ title, late, onClose }: AckConfirmationProps) {
  return (
    <Animated.View
      entering={FadeIn.duration(motion.durationMedium).reduceMotion(ReduceMotion.System)}
      style={styles.wrap}
    >
      <Notice
        icon={CircleCheck}
        tone="success"
        title="Kaydedildi. Teşekkürler."
        live="polite"
        footer={
          <Button variant="ghost" label="Teyidi kapat" onPress={onClose}>
            Tamam
          </Button>
        }
      >
        {late
          ? `“${title}” geç tamamlandı olarak kaydedildi. Yakınlarınız bunu görebilir.`
          : `“${title}” tamamlandı olarak kaydedildi. Yakınlarınız bunu görebilir.`}
      </Notice>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
});
