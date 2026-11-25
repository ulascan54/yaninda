import { router } from 'expo-router';
import { useState } from 'react';

import { FormError, Lead, Screen, ScreenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/text-field';
import { api, ApiError, type TokenResponse } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!email.trim() || !password) {
      setError('Lütfen e-posta adresinizi ve parolanızı yazın.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const tokens = await api<TokenResponse>('/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
        auth: false,
      });
      await signIn(tokens);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScreenTitle>Aile bireyi girişi</ScreenTitle>
      <Lead>Yakınınızın hatırlatmalarını takip etmek için giriş yapın.</Lead>
      <TextField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
      />
      <TextField
        label="Parola"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <FormError message={error} />
      <Button size="lg" label="Giriş yap" onPress={submit} loading={loading} disabled={loading}>
        Giriş yap
      </Button>
      <Button variant="link" label="Hesabınız yok mu? Hesap oluşturun" onPress={() => router.replace('/register')}>
        Hesabınız yok mu? Hesap oluşturun
      </Button>
      <Button variant="ghost" label="Geri dön" onPress={() => router.back()}>
        Geri dön
      </Button>
    </Screen>
  );
}
