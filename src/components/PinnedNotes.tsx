import { useState } from 'react';

import type { Note } from '../domain/note';
import { NoteList } from './NoteList';
import { Section } from './Section';

/** Yaz ekranı sade kalsın diye önce en son öne çıkarılan bu kadar not görünür. */
export const PINNED_VISIBLE = 3;

/** Yaz ekranındaki «Öne çıkanlar» (BL-28, ADR-033). Öne çıkan not yoksa görünmez. */
export function PinnedNotes({
  notes,
  onChanged,
}: {
  notes: readonly Note[];
  onChanged: () => void | Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  if (notes.length === 0) {
    return null;
  }
  const action =
    notes.length > PINNED_VISIBLE
      ? {
          label: expanded ? 'Daha az' : `Tümü (${notes.length})`,
          onPress: () => setExpanded(!expanded),
        }
      : undefined;
  return (
    <Section title="Öne çıkanlar" action={action}>
      <NoteList
        notes={expanded ? notes : notes.slice(0, PINNED_VISIBLE)}
        compact
        showCategory
        emptyMessage=""
        onChanged={onChanged}
      />
    </Section>
  );
}
