import { useLocalSearchParams } from 'expo-router';

import { CategoryScreen } from '../../screens/CategoryScreen';

export default function CategoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CategoryScreen categoryId={id} />;
}
