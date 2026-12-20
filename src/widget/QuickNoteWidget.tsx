import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { captureUrl } from '../shortcuts/capture';
import { darkColors, lightColors } from '../ui/theme';

export const QUICK_NOTE_WIDGET_NAME = 'QuickNote';

type Colors = typeof lightColors;

function Button({ label, uri, colors }: { label: string; uri: string; colors: Colors }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        flex: 1,
        height: 44,
        marginHorizontal: 4,
        borderRadius: 10,
        backgroundColor: colors.accent as `#${string}`,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <TextWidget
        text={label}
        style={{ fontSize: 14, fontWeight: '600', color: colors.onAccent as `#${string}` }}
      />
    </FlexWidget>
  );
}

/**
 * Android ana ekran widget'ı (BL-02, ADR-023): tek dokunuşla not yazma ve Gelen Kutusu. Not
 * içeriği göstermez (kilit ekranında/ekranda başkası görmesin); veritabanına erişmez.
 */
export function QuickNoteWidget({ dark = false }: { dark?: boolean }) {
  const colors = dark ? darkColors : lightColors;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        padding: 10,
        borderRadius: 16,
        backgroundColor: colors.surface as `#${string}`,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <TextWidget
        text="Akıllı Not"
        style={{ fontSize: 15, fontWeight: '700', color: colors.text as `#${string}` }}
      />
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
        <Button label="＋ Not yaz" uri={captureUrl('akillinot')} colors={colors} />
        <Button label="Gelen Kutusu" uri="akillinot://category/inbox" colors={colors} />
      </FlexWidget>
    </FlexWidget>
  );
}
