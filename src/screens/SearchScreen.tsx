import { type NativeStackNavigationProp, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { NoteList } from '../components/NoteList';
import { useDatabase } from '../data/DatabaseProvider';
import { searchNotes } from '../data/noteRepository';
import type { Note } from '../domain/note';
import { SEARCH_RESULT_LIMIT, searchTerms } from '../domain/search';
import { font, type Palette, radius, spacing, useColors, useThemedStyles } from '../ui/theme';

type SearchState =
  | { kind: 'idle' }
  | { kind: 'ready'; notes: Note[] }
  | { kind: 'error' };

/**
 * Tüm notlarda arama (BL-19). Her harfte yeniden aranır; geç gelen eski sonuç yok sayılır.
 * Bir sonuçtan not ekranına gidip dönünce sonuçlar yenilenir (düzenlenen/silinen not güncel görünür).
 */
export function SearchScreen() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const db = useDatabase();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const requestRef = useRef(0);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, undefined>>>();

  // Klavye, açılış kaydırması bittikten sonra açılır: geçiş sırasında açılan klavye ekranı
  // titretiyordu (P9-UI cihaz geri bildirimi). Yalnız ilk açılışta odaklanır.
  useEffect(() => {
    let focused = false;
    return navigation.addListener('transitionEnd', (event) => {
      if (!focused && !event.data.closing) {
        focused = true;
        inputRef.current?.focus();
      }
    });
  }, [navigation]);

  const runSearch = useCallback(
    async (value: string) => {
      const request = ++requestRef.current;
      if (searchTerms(value).length === 0) {
        setState({ kind: 'idle' });
        return;
      }
      try {
        const notes = await searchNotes(db, value);
        if (request === requestRef.current) {
          setState({ kind: 'ready', notes });
        }
      } catch {
        if (request === requestRef.current) {
          setState({ kind: 'error' });
        }
      }
    },
    [db],
  );

  useFocusEffect(
    useCallback(() => {
      void runSearch(query);
      // Yalnız odaklanınca yenile; yazarken `handleChange` arar.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [runSearch]),
  );

  function handleChange(value: string) {
    setQuery(value);
    void runSearch(value);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <TextInput
        style={styles.input}
        value={query}
        ref={inputRef}
        onChangeText={handleChange}
        placeholder="Notlarda ara"
        placeholderTextColor={colors.placeholder}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel="Arama metni"
      />
      {state.kind === 'error' && <Text style={styles.error}>Arama yapılamadı.</Text>}
      {state.kind === 'ready' && (
        <>
          <Text style={styles.count} accessibilityLiveRegion="polite">
            {state.notes.length === 0
              ? 'Eşleşen not yok.'
              : state.notes.length >= SEARCH_RESULT_LIMIT
                ? `İlk ${SEARCH_RESULT_LIMIT} sonuç`
                : `${state.notes.length} not`}
          </Text>
          {state.notes.length > 0 && (
            <NoteList
              notes={state.notes}
              showCategory
              emptyMessage=""
              onChanged={() => void runSearch(query)}
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: spacing.xl - 4,
      paddingBottom: spacing.xxl + 8,
    },
    input: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      fontSize: font.body,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    count: {
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
      fontSize: font.caption,
      color: colors.textMuted,
    },
    error: {
      marginTop: spacing.lg,
      fontSize: font.small,
      color: colors.danger,
    },
  });
