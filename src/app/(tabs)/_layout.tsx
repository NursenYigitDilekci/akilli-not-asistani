import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import type { ColorValue } from 'react-native';

import { listOpenTasks } from '../../data/noteRepository';
import { localDateKey } from '../../domain/localDate';
import type { Note } from '../../domain/note';
import { countDueNow, dueNowLabel } from '../../domain/taskGroups';
import { useLocalQuery } from '../../hooks/useLocalQuery';
import { useProcessing } from '../../processing/ProcessingProvider';
import { font, useColors } from '../../ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(name: IconName, focusedName: IconName) {
  function TabIcon({
    color,
    size,
    focused,
  }: {
    color: ColorValue;
    size: number;
    focused: boolean;
  }) {
    return (
      <Ionicons name={focused ? focusedName : name} size={size} color={String(color)} />
    );
  }
  return TabIcon;
}

/**
 * Alt sekmeler (ADR-026): Yaz (yakalama), Yapılacaklar (gruplu görevler), Notlar (kategoriler ve
 * son notlar). Her sekme tek bir işe odaklanır; not, kategori, arama ve ayarlar kök yığında açılır.
 */
export default function TabsLayout() {
  const colors = useColors();
  const openTasks = useLocalQuery<Note[]>(listOpenTasks, []);
  const { reload } = openTasks;
  const { version } = useProcessing().state;

  // İşlenen yeni girişler görev getirebilir; rozet güncel kalsın.
  useEffect(() => {
    if (version > 0) {
      void reload();
    }
  }, [version, reload]);

  const today = localDateKey(new Date());
  const dueNow = countDueNow(openTasks.data, today);
  const dueLabel = dueNowLabel(openTasks.data, today);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: font.caption - 1, fontWeight: '600' },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Yaz', tabBarIcon: tabIcon('create-outline', 'create') }}
      />
      <Tabs.Screen
        name="yapilacaklar"
        options={{
          title: 'Yapılacaklar',
          tabBarIcon: tabIcon('checkbox-outline', 'checkbox'),
          tabBarBadge: dueNow > 0 ? dueNow : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent },
          tabBarAccessibilityLabel:
            dueLabel === null ? 'Yapılacaklar' : `Yapılacaklar, ${dueLabel}`,
        }}
      />
      <Tabs.Screen
        name="notlar"
        options={{ title: 'Notlar', tabBarIcon: tabIcon('folder-outline', 'folder') }}
      />
    </Tabs>
  );
}
