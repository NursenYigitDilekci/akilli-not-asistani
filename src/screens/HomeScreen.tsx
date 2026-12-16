import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Section } from '../components/Section';
import { isBlankNoteText } from '../domain/noteInput';

/**
 * Ana ekran (P0 iskeleti).
 * Not giriş alanı doğrudan görünür. Kalıcı kayıt henüz yok (P1'de eklenecek);
 * bu yüzden Kaydet metni silmez ve sahte kayıt göstermez.
 */
export function HomeScreen() {
  const [text, setText] = useState('');
  const [info, setInfo] = useState<string | null>(null);

  const saveDisabled = isBlankNoteText(text);

  function handleChangeText(value: string) {
    setText(value);
    setInfo(null);
  }

  function handleSave() {
    if (saveDisabled) {
      return;
    }
    // P0: kalıcı kayıt yok. Metni alanda bırakıyoruz ki veri kaybolmasın.
    setInfo('Kaydetme henüz etkin değil (P1’de eklenecek). Metniniz alanda duruyor.');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.appTitle}>Akıllı Not Asistanı</Text>

          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Geliştirme önizlemesi: notlar henüz kaydedilmiyor.
            </Text>
          </View>

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={handleChangeText}
            placeholder="Aklındakini yaz…"
            placeholderTextColor="#9ca3af"
            multiline
            textAlignVertical="top"
            accessibilityLabel="Not metni"
          />

          <Pressable
            onPress={handleSave}
            disabled={saveDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: saveDisabled }}
            style={({ pressed }) => [
              styles.button,
              saveDisabled && styles.buttonDisabled,
              pressed && !saveDisabled && styles.buttonPressed,
            ]}
          >
            <Text style={styles.buttonText}>Kaydet</Text>
          </Pressable>

          {info !== null && (
            <Text style={styles.info} accessibilityLiveRegion="polite">
              {info}
            </Text>
          )}

          <Section title="Kategoriler">
            <EmptyState message="Henüz kategori yok." />
          </Section>

          <Section title="Son notlar">
            <EmptyState message="Henüz not yok." />
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  notice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#fef3c7',
  },
  noticeText: {
    fontSize: 13,
    color: '#92400e',
  },
  input: {
    marginTop: 16,
    minHeight: 120,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: '#111827',
  },
  button: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#2563eb',
  },
  buttonDisabled: {
    backgroundColor: '#93c5fd',
  },
  buttonPressed: {
    backgroundColor: '#1d4ed8',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  info: {
    marginTop: 8,
    fontSize: 14,
    color: '#374151',
  },
});
