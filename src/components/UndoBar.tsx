import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, MIN_TOUCH, type Palette, radius, spacing, useThemedStyles } from '../ui/theme';

/** «Geri al» çubuğunun ekranda kalma süresi. */
export const UNDO_VISIBLE_MS = 6000;
/** Alt sekme çubuğunun üstünde kalması için boşluk. */
const TAB_BAR_CLEARANCE = 60;

type UndoRequest = { message: string; onUndo: () => void };

type UndoApi = { showUndo: (request: UndoRequest) => void };

const UndoContext = createContext<UndoApi>({ showUndo: () => undefined });

/** Geri alınabilir bir işlemden sonra kısa süreli «Geri al» çubuğu gösterir (ADR-027). */
export function useUndo(): UndoApi {
  return useContext(UndoContext);
}

/** Çubuk her ekranın üstünde çizilir; ekran değişse de geri alma şansı kaybolmaz. */
export function UndoProvider({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [request, setRequest] = useState<UndoRequest | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setRequest(null);
  }, [clearTimer]);

  const showUndo = useCallback(
    (next: UndoRequest) => {
      clearTimer();
      setRequest(next);
      AccessibilityInfo.announceForAccessibility(`${next.message}. Geri al düğmesi ekranın altında.`);
      timerRef.current = setTimeout(hide, UNDO_VISIBLE_MS);
      // Yalnız solma: hareket yok, «Hareketi Azalt» için ayrı durum gerekmez.
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    },
    [clearTimer, hide, opacity],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const api = useMemo(() => ({ showUndo }), [showUndo]);

  return (
    <UndoContext.Provider value={api}>
      {children}
      {request !== null && (
        <Animated.View
          style={[styles.bar, { bottom: insets.bottom + TAB_BAR_CLEARANCE, opacity }]}
        >
          <Text style={styles.message} numberOfLines={1}>
            {request.message}
          </Text>
          <Pressable
            onPress={() => {
              hide();
              request.onUndo();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonText}>Geri al</Text>
          </Pressable>
        </Animated.View>
      )}
    </UndoContext.Provider>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    // Ters renk: içerikten açıkça ayrılır.
    bar: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: spacing.lg,
      borderRadius: radius.md,
      backgroundColor: colors.text,
    },
    message: {
      flex: 1,
      fontSize: font.small,
      color: colors.background,
    },
    button: {
      minHeight: MIN_TOUCH + 4,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    pressed: {
      opacity: 0.6,
    },
    buttonText: {
      fontSize: font.small,
      fontWeight: '700',
      color: colors.background,
      textDecorationLine: 'underline',
    },
  });
