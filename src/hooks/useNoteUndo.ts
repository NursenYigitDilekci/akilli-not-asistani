import { randomUUID } from 'expo-crypto';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useUndo } from '../components/UndoBar';
import { useDatabase } from '../data/DatabaseProvider';
import { emitDataChanged } from '../data/dataEvents';
import { restoreNotes } from '../data/trashRepository';

/** Çöp kutusuna taşınan notlar için kısa süreli «Geri al» çubuğu (ADR-031). Boş listede bir şey göstermez. */
export function useNoteUndo(): (trashedIds: readonly string[]) => void {
  const db = useDatabase();
  const { showUndo } = useUndo();
  return useCallback(
    (trashedIds) => {
      if (trashedIds.length === 0) {
        return;
      }
      showUndo({
        message:
          trashedIds.length === 1
            ? 'Not çöp kutusuna taşındı'
            : `${trashedIds.length} not çöp kutusuna taşındı`,
        onUndo: () => {
          restoreNotes(db, trashedIds, randomUUID).then(emitDataChanged, () =>
            Alert.alert('Geri alınamadı', 'Notlar çöp kutusunda duruyor; oradan geri getirebilirsin.'),
          );
        },
      });
    },
    [db, showUndo],
  );
}
