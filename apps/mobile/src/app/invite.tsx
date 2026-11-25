import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { FormError, Lead, Screen, ScreenTitle } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/text-field";
import { Text } from "@/components/ui/text";
import { View } from "@/components/ui/view";
import { api, ApiError, type TokenResponse } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { brand } from "@/theme/colors";
import { radius, spacing, typography } from "@/theme/tokens";

type Preview = {
  inviter_display_name: string;
  elder_display_name: string;
  expires_at: string;
  kind?: "new_elder" | "device_login" | "link_existing";
};

/** Yaşlı birey: aileden aldığı kodu girer, kimin davet ettiğini görür ve açıkça kabul eder. */
export default function InviteScreen() {
  const { signIn } = useAuth();
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function checkCode() {
    if (code.replace(/[^a-z0-9]/gi, "").length < 8) {
      setError("Davet kodu 8 karakterden oluşur. Örnek: ABCD-EFGH");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setPreview(
        await api<Preview>("/elder-invites/preview", {
          method: "POST",
          body: { code },
          auth: false,
        }),
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Kod kontrol edilemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function accept() {
    setLoading(true);
    setError(null);
    try {
      const tokens = await api<TokenResponse>("/elder-invites/redeem", {
        method: "POST",
        body: { code },
        auth: false,
      });
      await signIn(tokens);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Davet kabul edilemedi.");
    } finally {
      setLoading(false);
    }
  }

  if (preview?.kind === "device_login") {
    return (
      <Screen centered>
        <ScreenTitle>Bu telefonda giriş</ScreenTitle>
        <View style={styles.card}>
          <Text style={styles.cardText}>
            <Text style={styles.strong}>{preview.inviter_display_name}</Text>,
            bu telefonda{" "}
            <Text style={styles.strong}>{preview.elder_display_name}</Text>{" "}
            hesabınıza giriş yapmanız için bir kod oluşturdu.
          </Text>
        </View>
        <FormError message={error} />
        <Button
          size="lg"
          label="Giriş yap"
          onPress={accept}
          loading={loading}
          disabled={loading}
        >
          Giriş yap
        </Button>
        <Button
          variant="outline"
          label="Vazgeç"
          onPress={() => {
            setPreview(null);
            setCode("");
          }}
        >
          Vazgeç
        </Button>
      </Screen>
    );
  }

  if (preview) {
    return (
      <Screen centered>
        <ScreenTitle>Davetiniz var</ScreenTitle>
        <View style={styles.card}>
          <Text style={styles.cardText}>
            <Text style={styles.strong}>{preview.inviter_display_name}</Text>{" "}
            sizi Yanında’ya davet etti.
          </Text>
          <Text style={styles.cardText}>
            Uygulamada adınız:{" "}
            <Text style={styles.strong}>{preview.elder_display_name}</Text>
          </Text>
        </View>
        <Lead>
          Kabul ederseniz {preview.inviter_display_name}, hatırlatmalarınızı
          “Tamamladım” diye onaylayıp onaylamadığınızı görebilecek. Bu izni daha
          sonra geri alabilirsiniz.
        </Lead>
        <FormError message={error} />
        <Button
          size="lg"
          label="Kabul ediyorum"
          onPress={accept}
          loading={loading}
          disabled={loading}
        >
          Kabul ediyorum
        </Button>
        <Button
          variant="outline"
          label="Vazgeç"
          onPress={() => {
            setPreview(null);
            setCode("");
          }}
        >
          Vazgeç
        </Button>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenTitle>Davet kodunu girin</ScreenTitle>
      <Lead>
        Yakınınızın size verdiği 8 karakterlik davet veya giriş kodunu yazın.
      </Lead>
      <TextField
        label="Davet kodu"
        value={code}
        onChangeText={setCode}
        hint="Örnek: ABCD-EFGH"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={12}
        inputStyle={styles.codeInput}
        onSubmitEditing={checkCode}
      />
      <FormError message={error} />
      <Button
        size="lg"
        label="Devam"
        onPress={checkCode}
        loading={loading}
        disabled={loading}
      >
        Devam
      </Button>
      <Button variant="ghost" label="Geri dön" onPress={() => router.back()}>
        Geri dön
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: brand.white,
    borderWidth: 1,
    borderColor: brand.line,
  },
  cardText: { ...typography.body, color: brand.ink },
  strong: { fontWeight: "700", color: brand.petrol },
  codeInput: { fontSize: 24, letterSpacing: 2, fontWeight: "600" },
});
