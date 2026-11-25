import { InviteElderCard } from '@/components/invite-elder-card';
import { Lead } from '@/components/screen';
import { FamilyScreen } from '@/features/family/components/family-screen';

/** Yanında'yı ilk kez kullanacak bir yakın için davet kodu (kind: new_elder). */
export default function InviteElderScreen() {
  return (
    <FamilyScreen>
      <Lead>
        Yakınınız uygulamayı kendi telefonuna kurar, “Davet kodum var” seçeneğine dokunur ve bu kodu
        girer. Daveti kabul ettiğinde ana ekranınızda görünür.
      </Lead>
      <InviteElderCard />
    </FamilyScreen>
  );
}
