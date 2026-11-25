import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';

/** Büyük, metinli geri düğmesi (küçük sistem okları yerine). */
export function BackButton({ label = 'Geri dön' }: { label?: string }) {
  return (
    <Button
      variant="ghost"
      icon={ChevronLeft}
      label={label}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/elder'))}
      style={styles.button}
    >
      {label}
    </Button>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', paddingHorizontal: 8 },
});
