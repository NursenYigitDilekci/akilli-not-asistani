import * as Haptics from 'expo-haptics';

/** Titreşim desteklenmezse sessizce yok sayılır; kayıt akışını asla bozmaz. */
export function tapFeedback(kind: 'success' | 'error' | 'light'): void {
  const run =
    kind === 'light'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : Haptics.notificationAsync(
          kind === 'success'
            ? Haptics.NotificationFeedbackType.Success
            : Haptics.NotificationFeedbackType.Error,
        );
  run.catch(() => undefined);
}
