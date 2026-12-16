import { useLocalSearchParams } from 'expo-router';

import { NoteScreen } from '../../screens/NoteScreen';

export default function NoteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NoteScreen noteId={id} />;
}
