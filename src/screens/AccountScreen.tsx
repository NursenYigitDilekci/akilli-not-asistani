import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { AuthError } from '../auth/authClient';
import { InboxReminderSetting } from '../components/InboxReminderSetting';
import { ResurfaceSetting } from '../components/ResurfaceSetting';
import { useProcessing } from '../processing/ProcessingProvider';
import {
  type Palette,
  useColors,
  useThemedStyles,
} from '../ui/theme';

function errorText(error: unknown): string {
  return error instanceof AuthError ? error.message : 'Beklenmeyen bir hata oluştu.';
}

/**
 * Tek izinli hesapla giriş (ADR-009, ADR-016): e-posta + parola. Parola saklanmaz; yalnız oturum
 * belirteçleri güvenli depoda tutulur.
 * Yeni hesap buradan açılamaz. Giriş yalnız gerçek AI işlemesi için gerekir (D-09).
 */
export function AccountScreen() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const { config, client, session } = useAuth();
  const { run } = useProcessing();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  if (config === null || client === null) {
    return (
      <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
        <Text style={styles.body}>
          Sunucu yapılandırılmamış. Uygulama yerel simülasyonla çalışıyor; giriş gerekmez.
        </Text>
        <ResurfaceSetting />
        <InboxReminderSetting />
      </ScrollView>
    );
  }
  const auth = client;

  async function guard(task: () => Promise<void>) {
    if (busy) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (error) {
      setMessage({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  const signIn = () =>
    guard(async () => {
      await auth.signInWithPassword(email, password);
      setPassword('');
      setMessage({ kind: 'info', text: 'Giriş yapıldı. Bekleyen girişler işlenecek.' });
      run();
    });

  const signOut = () =>
    guard(async () => {
      await auth.signOut();
      setMessage({ kind: 'info', text: 'Çıkış yapıldı. Notlar cihazda kalır.' });
    });

  if (session !== null) {
    return (
      <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
        <Text style={styles.body}>Giriş yapılan hesap:</Text>
        <Text style={styles.email}>{session.email}</Text>
        <Text style={styles.hint}>
          Notlarınız yalnız bu cihazda saklanır. İşleme için giriş metni ve kategori adları güvenli
          sunucuya gönderilir.
        </Text>
        <Button label={busy ? 'Çıkış yapılıyor…' : 'Çıkış yap'} onPress={signOut} disabled={busy} />
        {message !== null && <Feedback {...message} />}
        <ResurfaceSetting />
        <InboxReminderSetting />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.body}>
        Gerçek AI işleme için izinli hesabınızla giriş yapın. Girişsiz de not alabilirsiniz;
        girişler cihazda bekler.
      </Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        editable={!busy}
        placeholder="E-posta"
        placeholderTextColor={colors.placeholder}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        accessibilityLabel="E-posta"
      />
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        editable={!busy}
        placeholder="Parola"
        placeholderTextColor={colors.placeholder}
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        secureTextEntry
        accessibilityLabel="Parola"
        onSubmitEditing={signIn}
      />
      <Button
        label={busy ? 'Giriş yapılıyor…' : 'Giriş yap'}
        onPress={signIn}
        disabled={busy || email.trim().length === 0 || password.length === 0}
      />
      {message !== null && <Feedback {...message} />}
      <ResurfaceSetting />
      <InboxReminderSetting />
    </ScrollView>
  );
}

function Button({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function Feedback({ kind, text }: { kind: 'info' | 'error'; text: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Text style={[styles.feedback, kind === 'error' && styles.error]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  container: {
    padding: 20,
  },
  body: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 21,
  },
  email: {
    marginTop: 6,
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  hint: {
    marginTop: 12,
    fontSize: 13,
    color: colors.textMuted,
  },
  input: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: colors.text,
  },
  button: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.accent,
  },
  buttonDisabled: {
    backgroundColor: colors.accentDisabled,
  },
  buttonPressed: {
    backgroundColor: colors.accentPressed,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.onAccent,
  },
  feedback: {
    marginTop: 12,
    fontSize: 14,
    color: colors.success,
  },
  error: {
    color: colors.danger,
  },
});
