import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { AuthError, MIN_PASSWORD_LENGTH } from '../auth/authClient';
import { isAppleSignInAvailable, signInWithApple, signInWithGoogle } from '../auth/socialSignIn';
import { Button, FeedbackText } from '../components/Buttons';
import { useDatabase } from '../data/DatabaseProvider';
import { wipeLocalData } from '../data/localDataRepository';
import { resetSyncBinding } from '../sync/syncEngine';
import { useEnableSync } from '../sync/useEnableSync';
import { useProcessing } from '../processing/ProcessingProvider';
import { font, type Palette, radius, spacing, useColors, useThemedStyles } from '../ui/theme';

type Message = { kind: 'info' | 'error'; text: string };
type Mode = 'signin' | 'signup' | 'reset';

function errorText(error: unknown): string {
  return error instanceof AuthError ? error.message : 'Beklenmeyen bir hata oluştu.';
}

/**
 * Hesap (ADR-009, ADR-016, ADR-020): e-posta + parolayla giriş; sunucuda açıksa hesap oluşturma,
 * parola sıfırlama, Google/Apple ile giriş; oturumdayken parola değiştirme ve hesabı silme.
 * Parola saklanmaz; yalnız oturum belirteçleri güvenli depoda tutulur. Giriş yalnız gerçek AI
 * işlemesi ve eşitleme için gerekir (D-09).
 */
export function AccountScreen() {
  const styles = useThemedStyles(makeStyles);
  const { config, client, session } = useAuth();
  const db = useDatabase();
  const { run } = useProcessing();
  const { offer } = useEnableSync();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const features = config?.features;
  useEffect(() => {
    if (features?.apple) {
      void isAppleSignInAvailable().then(setAppleAvailable);
    }
  }, [features?.apple]);

  if (config === null || client === null) {
    return (
      <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
        <Text style={styles.body}>
          Sunucu yapılandırılmamış. Uygulama yerel simülasyonla çalışıyor; giriş gerekmez.
        </Text>
      </ScrollView>
    );
  }
  const auth = client;
  const signupEnabled = config.features.signup;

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

  const afterSignIn = () => {
    setPassword('');
    run();
    // Yeni giren kişi hesap ayarlarında kalmaz; notları Yaz ekranında işlenirken görür (ADR-031).
    router.dismissTo('/');
    void offer();
  };

  const signIn = () =>
    guard(async () => {
      await auth.signInWithPassword(email, password);
      afterSignIn();
    });

  const signUp = () =>
    guard(async () => {
      const result = await auth.signUp(email, password);
      setPassword('');
      if (result.kind === 'signed_in') {
        afterSignIn();
      } else {
        setMessage({
          kind: 'info',
          text: 'Onay e-postası gönderildi. E-postadaki bağlantıya bu telefondan dokun; hesabın açılır ve giriş yapılır.',
        });
      }
    });

  const requestReset = () =>
    guard(async () => {
      await auth.requestPasswordReset(email);
      setMessage({
        kind: 'info',
        text: 'Bu e-postayla bir hesap varsa sıfırlama bağlantısı gönderildi. Bağlantıya bu telefondan dokun.',
      });
    });

  const google = () =>
    guard(async () => {
      const result = await signInWithGoogle(auth);
      if (result !== null) {
        afterSignIn();
      }
    });

  const apple = () =>
    guard(async () => {
      const result = await signInWithApple(auth);
      if (result !== null) {
        afterSignIn();
      }
    });

  const signOut = () =>
    guard(async () => {
      await auth.signOut();
      setMessage({ kind: 'info', text: 'Çıkış yapıldı. Notlar cihazda kalır.' });
    });

  const changePassword = () =>
    guard(async () => {
      await auth.updatePassword(password);
      setPassword('');
      setChangingPassword(false);
      setMessage({ kind: 'info', text: 'Parola değiştirildi.' });
    });

  function confirmDeleteAccount() {
    Alert.alert(
      'Hesabı sil',
      'Hesabın ve bulutta eşitlenen verilerin kalıcı olarak silinir. Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Devam',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Bu cihazdaki notlar', 'Bu telefondaki notlar da silinsin mi?', [
              { text: 'Vazgeç', style: 'cancel' },
              { text: 'Notlar telefonda kalsın', onPress: () => void deleteAccount(false) },
              {
                text: 'Telefondan da sil',
                style: 'destructive',
                onPress: () => void deleteAccount(true),
              },
            ]),
        },
      ],
    );
  }

  const deleteAccount = (wipe: boolean) =>
    guard(async () => {
      await auth.deleteAccount();
      if (wipe) {
        await wipeLocalData(db);
      } else {
        // Silinen hesaba bağlı eşitleme bırakılır; notlar telefonda yalnız yerel kalır.
        await resetSyncBinding(db);
      }
      setMessage({
        kind: 'info',
        text: wipe
          ? 'Hesabın ve bu cihazdaki notların silindi.'
          : 'Hesabın silindi. Notlar bu cihazda kaldı.',
      });
    });

  if (session !== null) {
    return (
      <ScrollView
        contentContainerStyle={styles.container}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.body}>Giriş yapılan hesap:</Text>
        <Text style={styles.email}>{session.email.length > 0 ? session.email : 'Hesap'}</Text>
        <Text style={styles.hint}>
          İşleme için giriş metni ve kategori adları güvenli sunucuya gönderilir. Eşitleme açıksa
          notların bu hesaba yedeklenir.
        </Text>
        <Button label={busy ? 'Bekle…' : 'Çıkış yap'} onPress={signOut} disabled={busy} />
        {changingPassword ? (
          <>
            <PasswordInput
              value={password}
              onChange={setPassword}
              busy={busy}
              placeholder={`Yeni parola (en az ${MIN_PASSWORD_LENGTH} karakter)`}
              newPassword
              onSubmit={changePassword}
            />
            <Button
              label="Parolayı kaydet"
              onPress={changePassword}
              disabled={busy || password.length < MIN_PASSWORD_LENGTH}
            />
          </>
        ) : (
          <Button
            label="Parolayı değiştir"
            variant="secondary"
            onPress={() => setChangingPassword(true)}
            disabled={busy}
          />
        )}
        {message !== null && <FeedbackText {...message} />}
        <View style={styles.dangerZone}>
          <Text style={styles.dangerTitle}>Tehlikeli bölge</Text>
          <Button
            label="Hesabı sil"
            variant="danger"
            onPress={confirmDeleteAccount}
            disabled={busy}
            accessibilityHint="Hesabını ve bulut verilerini kalıcı olarak siler"
          />
        </View>
      </ScrollView>
    );
  }

  const title =
    mode === 'signin' ? 'Giriş yap' : mode === 'signup' ? 'Hesap oluştur' : 'Parolamı unuttum';

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.body}>
        {mode === 'reset'
          ? 'E-postanı yaz; sıfırlama bağlantısı gönderelim.'
          : 'Gerçek AI işleme ve eşitleme için hesap gerekir. Girişsiz de not alabilirsin; girişler cihazda bekler.'}
      </Text>
      <EmailInput value={email} onChange={setEmail} busy={busy} />
      {mode !== 'reset' && (
        <PasswordInput
          value={password}
          onChange={setPassword}
          busy={busy}
          placeholder={mode === 'signup' ? `Parola (en az ${MIN_PASSWORD_LENGTH} karakter)` : 'Parola'}
          newPassword={mode === 'signup'}
          onSubmit={mode === 'signin' ? signIn : signUp}
        />
      )}
      {mode === 'signin' && (
        <Button
          label={busy ? 'Giriş yapılıyor…' : 'Giriş yap'}
          onPress={signIn}
          disabled={busy || email.trim().length === 0 || password.length === 0}
        />
      )}
      {mode === 'signup' && (
        <Button
          label={busy ? 'Hesap oluşturuluyor…' : 'Hesap oluştur'}
          onPress={signUp}
          disabled={busy || email.trim().length === 0 || password.length < MIN_PASSWORD_LENGTH}
        />
      )}
      {mode === 'reset' && (
        <Button
          label={busy ? 'Gönderiliyor…' : 'Bağlantı gönder'}
          onPress={requestReset}
          disabled={busy || email.trim().length === 0}
        />
      )}
      {message !== null && <FeedbackText {...message} />}

      {mode === 'signin' && (config.features.google || appleAvailable) && (
        <View style={styles.social}>
          <Text style={styles.or}>veya</Text>
          {appleAvailable && (
            <Button label="Apple ile devam et" variant="secondary" onPress={apple} disabled={busy} />
          )}
          {config.features.google && (
            <Button label="Google ile devam et" variant="secondary" onPress={google} disabled={busy} />
          )}
        </View>
      )}

      <View style={styles.links}>
        {mode !== 'signin' && <TextLink label="Girişe dön" onPress={() => setMode('signin')} />}
        {mode === 'signin' && signupEnabled && (
          <TextLink label="Hesabın yok mu? Hesap oluştur" onPress={() => setMode('signup')} />
        )}
        {mode === 'signin' && (
          <TextLink label="Parolamı unuttum" onPress={() => setMode('reset')} />
        )}
      </View>
      <TextLink label="Gizlilik politikası" onPress={() => router.push('/privacy')} />
    </ScrollView>
  );
}

function EmailInput({
  value,
  onChange,
  busy,
}: {
  value: string;
  onChange: (v: string) => void;
  busy: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      editable={!busy}
      placeholder="E-posta"
      placeholderTextColor={colors.placeholder}
      autoCapitalize="none"
      autoComplete="email"
      textContentType="emailAddress"
      keyboardType="email-address"
      accessibilityLabel="E-posta"
    />
  );
}

function PasswordInput({
  value,
  onChange,
  busy,
  placeholder,
  newPassword,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  busy: boolean;
  placeholder: string;
  newPassword: boolean;
  onSubmit: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      editable={!busy}
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
      autoCapitalize="none"
      autoComplete={newPassword ? 'new-password' : 'current-password'}
      textContentType={newPassword ? 'newPassword' : 'password'}
      secureTextEntry
      accessibilityLabel={placeholder}
      onSubmitEditing={onSubmit}
    />
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      hitSlop={8}
      style={({ pressed }) => [styles.linkTouch, pressed && styles.dimmed]}
    >
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    dimmed: {
      opacity: 0.6,
    },
    container: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl,
    },
    heading: {
      fontSize: font.title - 4,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.sm,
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
      marginTop: spacing.md,
      fontSize: font.caption,
      color: colors.textMuted,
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
    social: {
      marginTop: spacing.xl,
    },
    or: {
      textAlign: 'center',
      fontSize: font.caption,
      color: colors.textMuted,
    },
    links: {
      marginTop: spacing.xl,
    },
    linkTouch: {
      paddingVertical: spacing.sm,
    },
    link: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.accent,
    },
    dangerZone: {
      marginTop: spacing.xxl,
      paddingTop: spacing.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    dangerTitle: {
      fontSize: font.caption,
      fontWeight: '700',
      color: colors.danger,
    },
  });
