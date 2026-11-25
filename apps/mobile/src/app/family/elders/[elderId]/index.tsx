import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  BellPlus,
  BellRing,
  History,
  KeyRound,
  Unlink,
} from "lucide-react-native";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";

import { ScreenTitle } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import {
  getElderToday,
  listCareLinks,
  removeCareLink,
} from "@/features/family/api";
import {
  Card,
  ErrorBlock,
  LoadingBlock,
  Muted,
  NavRow,
  Note,
  SectionTitle,
} from "@/features/family/components/common";
import {
  elderWarnings,
  TodaySummaryView,
} from "@/features/family/components/elder-card";
import { FamilyScreen } from "@/features/family/components/family-screen";
import { OccurrenceRow } from "@/features/family/components/occurrence-status";
import { formatDayLong } from "@/features/family/format";
import {
  goHomeWithNotice,
  useApiQuery,
  useRedirectWhenLinkGone,
} from "@/features/family/use-api-query";
import { ApiError } from "@/lib/api";
import { brand } from "@/theme/colors";
import { typography } from "@/theme/tokens";

async function loadElder(elderId: string) {
  const [links, today] = await Promise.all([
    listCareLinks(),
    getElderToday(elderId),
  ]);
  const link = links.find((l) => l.elder_user.id === elderId);
  if (!link) throw new ApiError(404, "Bu yakınınızla bağlantı artık yok.");
  return { link, today };
}

export default function ElderDetailScreen() {
  const { elderId, name } = useLocalSearchParams<{
    elderId: string;
    name?: string;
  }>();
  const query = useApiQuery(`elder:${elderId}`, () => loadElder(elderId));
  useRedirectWhenLinkGone(query.error);
  const [removing, setRemoving] = useState(false);

  const link = query.data?.link;
  const today = query.data?.today;
  const elderName = link?.elder_user.display_name ?? name ?? "";
  const occurrences = [...(today?.occurrences ?? [])].sort((a, b) =>
    a.scheduled_at.localeCompare(b.scheduled_at),
  );

  function confirmRemove() {
    if (!link) return;
    Alert.alert(
      "Bağlantıyı kaldırmak istiyor musunuz?",
      `${elderName} adlı yakınınızın hatırlatmalarını ve geçmişini artık göremezsiniz; ` +
        "onay gelmediğinde size bildirim gönderilmez. Yeniden bağlanmak için yakınınızın yeni bir " +
        "bağlantı kodunu kendi telefonunda kabul etmesi gerekir.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Bağlantıyı kaldır",
          style: "destructive",
          onPress: () => void remove(link.id),
        },
      ],
    );
  }

  async function remove(linkId: string) {
    setRemoving(true);
    try {
      await removeCareLink(linkId);
      goHomeWithNotice("removed");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        goHomeWithNotice("removed");
        return;
      }
      Alert.alert(
        "Bağlantı kaldırılamadı",
        e instanceof ApiError ? e.message : "Lütfen tekrar deneyin.",
      );
    } finally {
      setRemoving(false);
    }
  }

  const params = { elderId, name: elderName };

  return (
    <FamilyScreen refreshing={query.refreshing} onRefresh={query.refresh}>
      <Stack.Screen options={{ title: elderName }} />
      <ScreenTitle>{elderName}</ScreenTitle>

      {/* Ana işlem: yemek, ilaç veya uyku hatırlatması oluştur */}
      <Button
        size="lg"
        icon={BellPlus}
        label={`${elderName} için yeni hatırlatma ekle`}
        onPress={() =>
          router.push({
            pathname: "/family/elders/[elderId]/reminders/new",
            params,
          })
        }
      >
        Hatırlatma ekle
      </Button>

      {query.loading ? <LoadingBlock /> : null}
      {query.error && !query.data && query.error.status !== 404 ? (
        <ErrorBlock error={query.error} onRetry={query.retry} />
      ) : null}

      {link && today ? (
        <>
          {elderWarnings(link).map((w) => (
            <Note key={w} tone="warning">
              {w}
            </Note>
          ))}

          <Card>
            <SectionTitle>Bugün · {formatDayLong(new Date())}</SectionTitle>
            <TodaySummaryView summary={today.summary} />
            {occurrences.length > 0 ? (
              <View>
                {occurrences.map((o) => (
                  <OccurrenceRow key={o.id} occurrence={o} />
                ))}
              </View>
            ) : (
              <Muted>Bugün için planlanmış hatırlatma yok.</Muted>
            )}
          </Card>

          <Note tone="info">
            “Onaylandı”, {elderName} adlı yakınınızın “Tamamladım” dediği
            anlamına gelir. Uygulama, örneğin ilacın alındığını doğrulamaz.
          </Note>
        </>
      ) : null}

      <View style={styles.links}>
        <NavRow
          icon={BellRing}
          title="Hatırlatmalar"
          subtitle="Yemek, ilaç ve uyku hatırlatmalarını düzenleyin"
          onPress={() =>
            router.push({
              pathname: "/family/elders/[elderId]/reminders",
              params,
            })
          }
        />
        <NavRow
          icon={History}
          title="Geçmiş"
          subtitle="Son günlerin onay durumları"
          onPress={() =>
            router.push({
              pathname: "/family/elders/[elderId]/history",
              params,
            })
          }
        />
        <NavRow
          icon={KeyRound}
          title="Yeni cihaz için giriş kodu"
          subtitle="Yakınınız telefon değiştirdiyse ya da oturumu kapandıysa"
          onPress={() =>
            router.push({
              pathname: "/family/elders/[elderId]/login-code",
              params,
            })
          }
        />
        {link ? (
          <NavRow
            icon={Unlink}
            tone="danger"
            title={removing ? "Bağlantı kaldırılıyor…" : "Bağlantıyı kaldır"}
            subtitle="Bu yakınınızı artık takip etmezsiniz"
            onPress={confirmRemove}
          />
        ) : null}
      </View>
      <Text style={styles.hint}>Güncellemek için ekranı aşağı çekin.</Text>
    </FamilyScreen>
  );
}

const styles = StyleSheet.create({
  links: { gap: 12 },
  hint: { ...typography.caption, color: brand.inkMuted, textAlign: "center" },
});
