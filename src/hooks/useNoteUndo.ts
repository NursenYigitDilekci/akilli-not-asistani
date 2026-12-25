import { randomUUID } from 'expo-crypto';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useUndo } from '../components/UndoBar';
import { useDatabase } from '../data/DatabaseProvider';
import { emitDataChanged } from '../data/dataEvents';
import { type DeletedNote, restoreNotes } from '../data/noteRepository';

/** Silinen notlar için kısa süreli «Geri al» çubuğu (ADR-031). Boş listede bir şey göstermez. */
export function useNoteUndo(): (deleted: readonly DeletedNote[]) => void {
  const db = useDatabase();
  const { showUndo } = useUndo();
  return useCallback(
    (deleted) => {
      if (deleted.length === 0) {
        return;
      }
      showUndo({
        message: deleted.length === 1 ? 'Not silindi' : `${deleted.length} not silindi`,
        onUndo: () => {
          restoreNotes(db, deleted, randomUUID).then(emitDataChanged, () =>
            Alert.alert('Geri alınamadı', 'Silinen notlar geri getirilemedi.'),
          );
        },
      });
    },
    [db, showUndo],
  );
}
