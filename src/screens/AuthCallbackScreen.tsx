import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { AuthError, MIN_PASSWORD_LENGTH } from '../auth/authClient';
import { parseCallbackUrl } from '../auth/pkce';
import { Button, FeedbackText } from '../components/Buttons';
import { useProcessing } from '../processing/ProcessingProvider';
import { useEnableSync } from '../sync/useEnableSync';
import { font, type Palette, radius, spacing, useColors, useThemedStyles } from '../ui/theme';

type State =
  | { kind: 'working' }
  | { kind: 'done'; text: string }
  | { kind: 'recovery' }
  | { kind: 'error'; text: string };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * E-posta bağlantıları ve Google girişinin döndüğü ekran (`akillinot://auth-callback`; ADR-020).
 * Gelen tek kullanımlık kod, bu cihazda başlatılan PKCE doğrulayıcısıyla oturuma çevrilir.
 * Sıfırlama bağlantısıysa yeni parola istenir.
 */
export function AuthCallbackScreen() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const { client, session } = useAuth();
  const { run } = useProcessing();
  const { offer } = useEnableSync();
  const search = useLocalSearchParams<{
    flow?: string;
    code?: string;
    error?: string;
    error_description?: string;
  }>();
  const url = Linking.useLinkingURL();
  const fromUrl = url === null ? {} : parseCallbackUrl(url);
  const flow = first(search.flow) ?? fromUrl.flow;
  const code = first(search.code) ?? fromUrl.code;
  const error = first(search.error) ?? fromUrl.error;

  const [state, setState] = useState<State>(() => {
    if (error !== undefined) {
      return {
        kind: 'error',
        text: 'Bağlantı geçersiz veya süresi dolmuş. İşlemi uygulamadan yeniden başlat.',
      };
    }
    if (code === undefined) {
      return session !== null
        ? { kind: 'done', text: 'Giriş yapıldı.' }
        : { kind: 'error', text: 'Bağlantıda kod yok. İşlemi uygulamadan yeniden başlat.' };
    }
    return { kind: 'working' };
  });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || client === null || error !== undefined || code === undefined) {
      return;
    }
    started.current = true;
    client.exchangeCode(code).then(
      () => {
        run();
        if (flow === 'recovery') {
          setState({ kind: 'recovery' });
        } else if (flow === 'signup') {
          setState({ kind: 'done', text: 'E-postan doğrulandı, giriş yapıldı.' });
        } else {
          setState({ kind: 'done', text: 'Giriş yapıldı.' });
        }
      },
      (e: unknown) =>
        setState({
          kind: 'error',
          text: e instanceof AuthError ? e.message : 'Giriş tamamlanamadı.',
        }),
    );
  }, [client, code, error, flow, run]);

  async function savePassword() {
    if (client === null || busy) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await client.updatePassword(password);
      setPassword('');
      setState({ kind: 'done', text: 'Yeni parolan kaydedildi.' });
    } catch (e) {
      setMessage(e instanceof AuthError ? e.message : 'Parola kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  const goHome = () => {
    router.replace('/');
    if (flow === 'signup') {
      void offer();
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      {state.kind === 'working' && <ActivityIndicator accessibilityLabel="Bekle" />}
      {state.kind === 'done' && (
        <>
          <Text style={styles.body}>{state.text}</Text>
          <Button label="Ana ekrana dön" onPress={goHome} />
        </>
      )}
      {state.kind === 'error' && (
        <>
          <FeedbackText kind="error" text={state.text} />
          <Button label="Hesap ekranına git" onPress={() => router.replace('/account')} />
        </>
      )}
      {state.kind === 'recovery' && (
        <>
          <Text style={styles.body}>Yeni parolanı belirle.</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            editable={!busy}
            placeholder={`Yeni parola (en az ${MIN_PASSWORD_LENGTH} karakter)`}
            placeholderTextColor={colors.placeholder}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            secureTextEntry
            accessibilityLabel="Yeni parola"
            onSubmitEditing={() => void savePassword()}
          />
          <Button
            label={busy ? 'Kaydediliyor…' : 'Parolayı kaydet'}
            onPress={() => void savePassword()}
            disabled={busy || password.length < MIN_PASSWORD_LENGTH}
          />
          {message !== null && <FeedbackText kind="error" text={message} />}
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      padding: spacing.xl - 4,
    },
    body: {
      fontSize: font.body,
      lineHeight: 22,
      color: colors.text,
    },
    input: {
      marginTop: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: radius.md - 2,
      padding: spacing.md,
      fontSize: font.body,
      color: colors.text,
    },
  });
