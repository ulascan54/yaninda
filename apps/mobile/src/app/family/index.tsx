import { router, useLocalSearchParams } from "expo-router";
import {
  Bell,
  BellPlus,
  LogOut,
  Settings,
  UserPlus,
  Users,
} from "lucide-react-native";
import { Alert, StyleSheet, View } from "react-native";

import { InviteElderCard } from "@/components/invite-elder-card";
import { Lead, ScreenTitle } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { getElderToday, listCareLinks } from "@/features/family/api";
import {
  ErrorBlock,
  LoadingBlock,
  Muted,
  NavRow,
  Note,
  SectionTitle,
} from "@/features/family/components/common";
import { ElderCard } from "@/features/family/components/elder-card";
import { FamilyScreen } from "@/features/family/components/family-screen";
import type { CareLink, TodaySummary } from "@/features/family/types";
import { REVOKED_NOTICE, useApiQuery } from "@/features/family/use-api-query";
import { useAuth } from "@/providers/auth-provider";
import { spacing } from "@/theme/tokens";

type ElderEntry = {
  link: CareLink;
  summary: TodaySummary | null;
  todayError: boolean;
};

async function loadHome(): Promise<ElderEntry[]> {
  const links = await listCareLinks();
  // Her yakın için bugünün özeti; biri başarısız olursa diğerleri yine gösterilir.
  const todays = await Promise.allSettled(
    links.map((l) => getElderToday(l.elder_user.id)),
  );
  return links.map((link, i) => {
    const result = todays[i];
    return result.status === "fulfilled"
      ? { link, summary: result.value.summary, todayError: false }
      : { link, summary: null, todayError: true };
  });
}

const NOTICES: Record<string, string> = {
  [REVOKED_NOTICE]: "Bu yakınınızla bağlantı artık yok. Liste güncellendi.",
  removed: "Bağlantı kaldırıldı.",
};

export default function FamilyHomeScreen() {
  const { user, signOut } = useAuth();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const query = useApiQuery("family-home", loadHome);
  const entries = query.data;
  const noticeText = notice ? NOTICES[notice] : undefined;

  function confirmSignOut() {
    Alert.alert(
      "Oturumu kapatmak istiyor musunuz?",
      "Tekrar girmek için e-posta ve parolanız gerekir.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Oturumu kapat",
          style: "destructive",
          onPress: () => void signOut(),
        },
      ],
    );
  }

  return (
    <FamilyScreen
      withHeader={false}
      refreshing={query.refreshing}
      onRefresh={query.refresh}
    >
      <ScreenTitle>Merhaba {user?.display_name}</ScreenTitle>

      {noticeText ? (
        <Note
          tone="info"
          action={
            <Button
              variant="ghost"
              size="sm"
              label="Bildirimi kapat"
              onPress={() => router.setParams({ notice: undefined })}
            >
              Tamam
            </Button>
          }
        >
          {noticeText}
        </Note>
      ) : null}

      {query.loading ? <LoadingBlock label="Yakınlarınız yükleniyor" /> : null}
      {query.error && !entries ? (
        <ErrorBlock error={query.error} onRetry={query.retry} />
      ) : null}
      {query.error && entries ? (
        <Note tone="warning">
          Bilgiler güncellenemedi: {query.error.message}
        </Note>
      ) : null}

      {entries && entries.length === 0 ? (
        <>
          <Lead>
            Henüz bağlı bir yakınınız yok. Yakınınız için bir davet kodu
            oluşturun; yakınınız Yanında uygulamasını kendi telefonuna kurup
            “Davet kodum var” seçeneğiyle bu kodu girdiğinde burada görünür.
          </Lead>
          <InviteElderCard />
          <Muted>Yakınınız Yanında’yı zaten kullanıyorsa:</Muted>
          <NavRow
            icon={Users}
            title="Mevcut bir yakını ekle"
            subtitle="Bağlantı kodu oluşturun, yakınınız kendi uygulamasında kabul etsin"
            onPress={() => router.push("/family/link-existing")}
          />
        </>
      ) : null}

      {entries && entries.length > 0 ? (
        <>
          <Lead>
            Yakınlarınızın bugünkü durumu. Güncellemek için ekranı aşağı çekin.
          </Lead>
          <View style={styles.list}>
            {entries.map((e) => (
              <View key={e.link.id} style={styles.entry}>
                <ElderCard
                  link={e.link}
                  summary={e.summary}
                  todayError={e.todayError}
                  onPress={() =>
                    router.push({
                      pathname: "/family/elders/[elderId]",
                      params: {
                        elderId: e.link.elder_user.id,
                        name: e.link.elder_user.display_name,
                      },
                    })
                  }
                />
                <Button
                  variant="secondary"
                  icon={BellPlus}
                  label={`${e.link.elder_user.display_name} için hatırlatma ekle`}
                  onPress={() =>
                    router.push({
                      pathname: "/family/elders/[elderId]/reminders/new",
                      params: {
                        elderId: e.link.elder_user.id,
                        name: e.link.elder_user.display_name,
                      },
                    })
                  }
                >
                  Hatırlatma ekle
                </Button>
              </View>
            ))}
          </View>
          <SectionTitle>Yakın ekle</SectionTitle>
          <NavRow
            icon={UserPlus}
            title="Yeni bir yakını davet et"
            subtitle="Yanında’yı ilk kez kullanacak yakınınız için"
            onPress={() => router.push("/family/invite")}
          />
          <NavRow
            icon={Users}
            title="Mevcut bir yakını ekle"
            subtitle="Yanında’yı zaten kullanan yakınınız için"
            onPress={() => router.push("/family/link-existing")}
          />
        </>
      ) : null}

      <SectionTitle>Diğer</SectionTitle>
      <NavRow
        icon={Bell}
        title="Gönderilen bildirimler"
        subtitle="Size gönderilen gecikme bildirimleri"
        onPress={() => router.push("/family/notifications")}
      />
      <NavRow
        icon={Settings}
        title="Ayarlar"
        subtitle="Adınızı değiştirin"
        onPress={() => router.push("/family/settings")}
      />
      <Button
        variant="ghost"
        icon={LogOut}
        label="Oturumu kapat"
        onPress={confirmSignOut}
      >
        Oturumu kapat
      </Button>
    </FamilyScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.lg },
  entry: { gap: spacing.sm },
});
