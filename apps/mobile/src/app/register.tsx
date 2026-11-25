import { router } from 'expo-router';
import { useState } from 'react';

import { FormError, Lead, Screen, ScreenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/text-field';
import { api, ApiError, type TokenResponse } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';

const MIN_PASSWORD = 8;

export default function RegisterScreen() {
  const { signIn } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!name.trim() || !email.trim()) {
      setError('Lütfen adınızı ve e-posta adresinizi yazın.');
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(`Parola en az ${MIN_PASSWORD} karakter olmalı.`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const tokens = await api<TokenResponse>('/auth/register', {
        method: 'POST',
        body: { display_name: name.trim(), email: email.trim(), password },
        auth: false,
      });
      await signIn(tokens);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Hesap oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScreenTitle>Aile hesabı oluşturun</ScreenTitle>
      <Lead>
        Hesabınızla yakınınızı davet edebilir ve hatırlatmalarını takip edebilirsiniz.
      </Lead>
      <TextField label="Adınız" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <TextField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <TextField
        label={`Parola (en az ${MIN_PASSWORD} karakter)`}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={submit}
      />
      <FormError message={error} />
      <Button size="lg" label="Hesap oluştur" onPress={submit} loading={loading} disabled={loading}>
        Hesap oluştur
      </Button>
      <Button variant="link" label="Zaten hesabınız var mı? Giriş yapın" onPress={() => router.replace('/sign-in')}>
        Zaten hesabınız var mı? Giriş yapın
      </Button>
    </Screen>
  );
}
