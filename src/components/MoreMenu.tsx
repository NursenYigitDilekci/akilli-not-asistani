import Ionicons from '@expo/vector-icons/Ionicons';
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet } from 'react-native';

import { MIN_TOUCH, useColors } from '../ui/theme';

type Props = {
  /** Ekran okuyucu için: neyin seçenekleri olduğu. */
  accessibilityLabel: string;
  action: { label: string; onPress: () => void };
  disabled?: boolean;
};

/**
 * Seyrek kullanılan yıkıcı işlemi «⋯» arkasına alır (BL-23): içerikten önce göze çarpmaz.
 * iPhone'da sistem seçenek listesi, Android'de sistem penceresi açılır; işlem kendi onayını sorar.
 */
export function MoreMenu({ accessibilityLabel, action, disabled = false }: Props) {
  const colors = useColors();

  function open() {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [action.label, 'Vazgeç'],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
        },
        (index) => {
          if (index === 0) {
            action.onPress();
          }
        },
      );
      return;
    }
    Alert.alert('Seçenekler', undefined, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: action.label, style: 'destructive', onPress: action.onPress },
    ]);
  }

  return (
    <Pressable
      onPress={open}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}
    >
      <Ionicons name="ellipsis-horizontal" size={22} color={colors.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.5,
  },
});
