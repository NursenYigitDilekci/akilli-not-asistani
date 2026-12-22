import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform } from 'react-native';

import { formatTime } from '../domain/clockTime';
import { useColorSchemeName } from '../ui/theme';
import { BottomSheet, SheetButton } from './BottomSheet';
import { LinkRow } from './LinkRow';

/**
 * Saat ve dakika seçimi (BL-21): Android'de sistem penceresi, iOS'ta alttan panelde sistem çarkı.
 * iOS çarkı her harekette değer verir; yalnız «Tamam» ile seçilen değer iletilir.
 */
export function TimeField({
  hour,
  minute,
  onChange,
}: {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
}) {
  const scheme = useColorSchemeName();
  const [draft, setDraft] = useState<Date | null>(null);

  function open() {
    const value = new Date();
    value.setHours(hour, minute, 0, 0);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'time',
        is24Hour: true,
        onValueChange: (_event, date) => onChange(date.getHours(), date.getMinutes()),
      });
    } else {
      setDraft(value);
    }
  }

  function confirm() {
    if (draft !== null) {
      onChange(draft.getHours(), draft.getMinutes());
      setDraft(null);
    }
  }

  return (
    <>
      <LinkRow title="Saat" value={formatTime(hour, minute)} onPress={open} />
      <BottomSheet visible={draft !== null} title="Saat" onClose={() => setDraft(null)}>
        {draft !== null && (
          <DateTimePicker
            value={draft}
            mode="time"
            display="spinner"
            locale="tr-TR"
            themeVariant={scheme}
            onValueChange={(_event, date) => setDraft(date)}
          />
        )}
        <SheetButton label="Tamam" onPress={confirm} />
      </BottomSheet>
    </>
  );
}
