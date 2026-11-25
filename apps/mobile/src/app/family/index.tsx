import { InviteElderCard } from '@/components/invite-elder-card';
import { Lead, Screen, ScreenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/auth-provider';

export default function FamilyHomeScreen() {
  const { user, signOut } = useAuth();
  return (
    <Screen>
      <ScreenTitle>Merhaba {user?.display_name}</ScreenTitle>
      <Lead>Yakınlarınızın hatırlatmalarını buradan takip edeceksiniz.</Lead>
      <InviteElderCard />
      <Button variant="ghost" label="Oturumu kapat" onPress={signOut}>
        Oturumu kapat
      </Button>
    </Screen>
  );
}
