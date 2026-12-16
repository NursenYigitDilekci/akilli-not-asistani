import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { AuthError } from '../auth/authClient';
import { useProcessing } from '../processing/ProcessingProvider';

type Step = 'email' | 'code';

function errorText(error: unknown): string {
  return error instanceof AuthError ? error.message : 'Beklenmeyen bir hata oluştu.';
}

/**
 * Tek izinli hesapla giriş (ADR-009, ADR-016): e-postaya gelen tek kullanımlık kodla.
 * Yeni hesap buradan açılamaz. Giriş yalnız gerçek AI işlemesi için gerekir (D-09).
 */
export function AccountScreen() {
  const { config, client, session } = useAuth();
  const { run } = useProcessing();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  if (config === null || client === null) {
    return (
      <View style={styles.container}>
        <Text style={styles.body}>
          Sunucu yapılandırılmamış. Uygulama yerel simülasyonla çalışıyor; giriş gerekmez.
        </Text>
      </View>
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

  const requestCode = () =>
    guard(async () => {
      await auth.requestCode(email);
      setStep('code');
      setMessage({ kind: 'info', text: 'Kod e-posta adresinize gönderildi.' });
    });

  const verify = () =>
    guard(async () => {
      await auth.verifyCode(email, code);
      setCode('');
      setStep('email');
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
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.body}>Giriş yapılan hesap:</Text>
        <Text style={styles.email}>{session.email}</Text>
        <Text style={styles.hint}>
          Notlarınız yalnız bu cihazda saklanır. İşleme için giriş metni ve kategori adları güvenli
          sunucuya gönderilir.
        </Text>
        <Button label={busy ? 'Çıkış yapılıyor…' : 'Çıkış yap'} onPress={signOut} disabled={busy} />
        {message !== null && <Feedback {...message} />}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.body}>
        Gerçek AI işleme için izinli hesabınızla giriş yapın. Girişsiz de not alabilirsiniz;
        girişler cihazda bekler.
      </Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        editable={!busy && step === 'email'}
        placeholder="E-posta"
        placeholderTextColor="#9ca3af"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        accessibilityLabel="E-posta"
      />
      {step === 'email' ? (
        <Button
          label={busy ? 'Gönderiliyor…' : 'Kod gönder'}
          onPress={requestCode}
          disabled={busy || email.trim().length === 0}
        />
      ) : (
        <>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            editable={!busy}
            placeholder="E-postadaki kod"
            placeholderTextColor="#9ca3af"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            accessibilityLabel="Doğrulama kodu"
          />
          <Button
            label={busy ? 'Doğrulanıyor…' : 'Giriş yap'}
            onPress={verify}
            disabled={busy || code.trim().length === 0}
          />
          <Pressable
            onPress={() => {
              setStep('email');
              setCode('');
              setMessage(null);
            }}
            disabled={busy}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={styles.secondary}>E-postayı değiştir</Text>
          </Pressable>
        </>
      )}
      {message !== null && <Feedback {...message} />}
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
  return (
    <Text style={[styles.feedback, kind === 'error' && styles.error]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
  },
  body: {
    fontSize: 15,
    color: '#111827',
    lineHeight: 21,
  },
  email: {
    marginTop: 6,
    fontSize: 17,
    fontWeight: '600',
    color: '#111827',
  },
  hint: {
    marginTop: 12,
    fontSize: 13,
    color: '#6b7280',
  },
  input: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: '#111827',
  },
  button: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#2563eb',
  },
  buttonDisabled: {
    backgroundColor: '#93c5fd',
  },
  buttonPressed: {
    backgroundColor: '#1d4ed8',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  secondary: {
    marginTop: 14,
    fontSize: 14,
    color: '#2563eb',
    textAlign: 'center',
  },
  feedback: {
    marginTop: 12,
    fontSize: 14,
    color: '#047857',
  },
  error: {
    color: '#b91c1c',
  },
});
