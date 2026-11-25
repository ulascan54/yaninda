import { Alert } from 'react-native';

import { Lead, Screen, ScreenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/auth-provider';

export default function ElderHomeScreen() {
  const { user, signOut } = useAuth();

  function confirmSignOut() {
    // Yaşlı bireyin parolası yok: yeniden giriş için aileden yeni bir kod gerekir.
    Alert.alert(
      'Oturumu kapatmak istiyor musunuz?',
      'Tekrar giriş yapmak için yakınınızdan yeni bir davet kodu almanız gerekecek.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Oturumu kapat', style: 'destructive', onPress: signOut },
      ]
    );
  }

  return (
    <Screen>
      <ScreenTitle>Merhaba {user?.display_name}</ScreenTitle>
      <Lead>Hatırlatmalarınız burada görünecek.</Lead>
      <Button variant="ghost" label="Oturumu kapat" onPress={confirmSignOut}>
        Oturumu kapat
      </Button>
    </Screen>
  );
}
