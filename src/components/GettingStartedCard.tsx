import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { createCategory } from '../data/categoryRepository';
import { emitDataChanged } from '../data/dataEvents';
import { useDatabase } from '../data/DatabaseProvider';
import { type OnboardingStep, type OnboardingStepId, STARTER_CATEGORIES } from '../domain/onboarding';
import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';
import { Button, FeedbackText } from './Buttons';

type Props = {
  steps: OnboardingStep[];
  signedIn: boolean;
  onExample: () => void;
  onHide: () => void;
};

/**
 * Yeni kullanıcı için «Başlarken» kartı (ADR-030). Yer kaplamasın diye yalnız sıradaki adım açıktır;
 * başka bir adıma dokununca o açılır, sıra zorunlu değildir.
 */
export function GettingStartedCard({ steps, signedIn, onExample, onHide }: Props) {
  const styles = useThemedStyles(makeStyles);
  const [chosen, setChosen] = useState<OnboardingStepId | null>(null);
  const open = steps.find((step) => step.id === chosen && !step.done) ?? steps.find((s) => !s.done);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.heading} accessibilityRole="header">
          Başlarken
        </Text>
        <Pressable
          onPress={onHide}
          accessibilityRole="button"
          accessibilityHint="Kartı kapatır; anlatım Ayarlar’da kalır"
          hitSlop={8}
          style={({ pressed }) => [styles.hide, pressed && styles.pressed]}
        >
          <Text style={styles.hideText}>Gizle</Text>
        </Pressable>
      </View>

      {steps.map((step, index) => (
        <View key={step.id}>
          <Pressable
            onPress={() => setChosen(step.id)}
            disabled={step.done}
            accessibilityRole="button"
            accessibilityLabel={`${step.title}${step.done ? ', tamamlandı' : ''}`}
            accessibilityState={{ disabled: step.done, expanded: step.id === open?.id }}
            style={({ pressed }) => [styles.step, pressed && styles.pressed]}
          >
            <Text style={[styles.mark, step.done && styles.markDone]}>
              {step.done ? '✓' : `${index + 1}.`}
            </Text>
            <Text style={[styles.title, step.done && styles.titleDone]}>{step.title}</Text>
          </Pressable>
          {step.id === open?.id && (
            <View style={styles.body}>
              {step.id === 'account' && <AccountStep signedIn={signedIn} />}
              {step.id === 'categories' && <CategoriesStep />}
              {step.id === 'firstNote' && (
                <>
                  <Text style={styles.text}>
                    Birkaç şeyi tek seferde yazabilirsin; ayrı ayrı kaydedilir.
                  </Text>
                  <Button label="Örneği dene" variant="secondary" onPress={onExample} />
                </>
              )}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function AccountStep({ signedIn }: { signedIn: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <>
      <Text style={styles.text}>
        {signedIn
          ? 'Giriş yaptın. Notlarının ayrılması için neyin gönderildiğini gör ve onayla.'
          : 'Notlarının ayrılması için gerekir. O zamana kadar yazdıkların telefonunda bekler.'}
      </Text>
      <Button
        label={signedIn ? 'Gör ve onayla' : 'Giriş yap'}
        variant="secondary"
        onPress={() => router.push(signedIn ? '/consent' : '/account')}
      />
    </>
  );
}

function CategoriesStep() {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const savingRef = useRef(false);

  function toggle(name: string) {
    setSelected((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name],
    );
  }

  async function add() {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    const start = Date.now();
    try {
      // Listedeki sırayla eklenir. Aynı ad zaten varsa atlanır; tekrar denemek mükerrer üretmez.
      const names = STARTER_CATEGORIES.filter((name) => selected.includes(name));
      for (const [index, name] of names.entries()) {
        await createCategory(db, {
          id: randomUUID(),
          name,
          createdAt: new Date(start + index).toISOString(),
        });
      }
      emitDataChanged();
    } catch {
      setFailed(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <Text style={styles.text}>Notların bunlara ayrılır. Sonra değiştirebilirsin.</Text>
      <View style={styles.chips}>
        {STARTER_CATEGORIES.map((name) => {
          const checked = selected.includes(name);
          return (
            <Pressable
              key={name}
              onPress={() => toggle(name)}
              disabled={saving}
              accessibilityRole="checkbox"
              accessibilityLabel={name}
              accessibilityState={{ checked, disabled: saving }}
              style={({ pressed }) => [
                styles.chip,
                checked && styles.chipChecked,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.chipText, checked && styles.chipTextChecked]}>
                {checked ? `✓ ${name}` : name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Button
        label={selected.length === 0 ? 'Seçilenleri ekle' : `Seçilenleri ekle (${selected.length})`}
        onPress={() => void add()}
        disabled={saving || selected.length === 0}
      />
      <Pressable
        onPress={() => router.push('/categories')}
        accessibilityRole="link"
        style={({ pressed }) => [styles.own, pressed && styles.pressed]}
      >
        <Text style={styles.ownText}>Kendi kategorimi yazayım</Text>
      </Pressable>
      {failed && <FeedbackText kind="error" text="Eklenemedi. Tekrar dene." />}
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      marginBottom: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heading: {
      fontSize: font.heading,
      fontWeight: '700',
      color: colors.text,
    },
    hide: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingLeft: spacing.md,
    },
    hideText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.textMuted,
    },
    step: {
      minHeight: MIN_TOUCH,
      flexDirection: 'row',
      alignItems: 'center',
    },
    mark: {
      width: 26,
      fontSize: font.body,
      fontWeight: '600',
      color: colors.textMuted,
    },
    markDone: {
      color: colors.success,
    },
    title: {
      flex: 1,
      fontSize: font.body,
      fontWeight: '600',
      color: colors.text,
    },
    titleDone: {
      color: colors.textMuted,
    },
    body: {
      paddingBottom: spacing.md,
    },
    text: {
      fontSize: font.small,
      lineHeight: 21,
      color: colors.text,
    },
    chips: {
      marginTop: spacing.md,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipChecked: {
      borderColor: colors.accent,
      backgroundColor: colors.accent,
    },
    chipText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.text,
    },
    chipTextChecked: {
      color: colors.onAccent,
    },
    own: {
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ownText: {
      fontSize: font.small,
      fontWeight: '600',
      color: colors.accent,
    },
    pressed: {
      opacity: 0.6,
    },
  });
