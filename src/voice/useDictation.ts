import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";

import { useDatabase } from "../data/DatabaseProvider";
import { getSetting, setSetting } from "../data/settingsRepository";
import {
  DICTATION_LANG,
  dictationErrorMessage,
  hasTurkishLocale,
  pickTranscript,
  VOICE_NETWORK_OK_KEY,
} from "./dictation";
import { getSpeechModule } from "./speechModule";

export type DictationState = {
  /** Yerel modül var mı (Expo Go'da yok)? */
  supported: boolean;
  listening: boolean;
  /** Konuşulurken anlık (henüz kesinleşmemiş) metin. */
  partial: string;
  error: string | null;
};

function confirmNetworkRecognition(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Ses sunucuda tanınacak",
      "Bu telefonda Türkçe konuşma tanıma cihaz üzerinde yapılamıyor. Devam edersen sesin metne çevrilmesi için Apple veya Google sunucusuna gider (ses bu uygulamada saklanmaz). Klavyedeki mikrofon da aynı şekilde çalışır.",
      [
        { text: "Vazgeç", style: "cancel", onPress: () => resolve(false) },
        { text: "Devam et", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Sesle yazma (BL-01, ADR-022). Kesinleşen her cümle `onText` ile verilir; ekran onu yazı alanına
 * ekler. Mümkünse tanıma cihaz üzerinde yapılır; değilse kullanıcıdan bir kez onay alınır.
 */
export function useDictation(onText: (text: string) => void) {
  const db = useDatabase();
  const speech = getSpeechModule();
  const [state, setState] = useState<DictationState>({
    supported: speech !== null,
    listening: false,
    partial: "",
    error: null,
  });
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);
  const listeningRef = useRef(false);

  useEffect(() => {
    if (speech === null) {
      return;
    }
    const subscriptions = [
      speech.addListener("result", (event) => {
        const transcript = pickTranscript(event);
        if (transcript === null) {
          return;
        }
        if (event.isFinal) {
          onTextRef.current(transcript);
          setState((s) => ({ ...s, partial: "" }));
        } else {
          setState((s) => ({ ...s, partial: transcript }));
        }
      }),
      speech.addListener("error", (event) => {
        setState((s) => ({ ...s, error: dictationErrorMessage(event.error) }));
      }),
      speech.addListener("end", () => {
        listeningRef.current = false;
        setState((s) => ({ ...s, listening: false, partial: "" }));
      }),
    ];
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      if (listeningRef.current) {
        speech.abort();
        listeningRef.current = false;
      }
    };
  }, [speech]);

  const start = useCallback(async () => {
    if (speech === null || listeningRef.current) {
      return;
    }
    setState((s) => ({ ...s, error: null, partial: "" }));
    try {
      const permission = await speech.requestPermissionsAsync();
      if (!permission.granted) {
        setState((s) => ({
          ...s,
          error: dictationErrorMessage("not-allowed"),
        }));
        return;
      }
      if (!speech.isRecognitionAvailable()) {
        setState((s) => ({
          ...s,
          error: dictationErrorMessage("service-not-allowed"),
        }));
        return;
      }
      let onDevice = false;
      try {
        onDevice =
          speech.supportsOnDeviceRecognition() &&
          hasTurkishLocale(
            (await speech.getSupportedLocales({})).installedLocales,
          );
      } catch {
        onDevice = false;
      }
      if (!onDevice && (await getSetting(db, VOICE_NETWORK_OK_KEY)) !== "1") {
        if (!(await confirmNetworkRecognition())) {
          return;
        }
        await setSetting(db, VOICE_NETWORK_OK_KEY, "1");
      }
      listeningRef.current = true;
      setState((s) => ({ ...s, listening: true }));
      speech.start({
        lang: DICTATION_LANG,
        interimResults: true,
        continuous: true,
        addsPunctuation: true,
        requiresOnDeviceRecognition: onDevice,
      });
    } catch {
      listeningRef.current = false;
      setState((s) => ({
        ...s,
        listening: false,
        error: dictationErrorMessage("unknown"),
      }));
    }
  }, [db, speech]);

  const stop = useCallback(() => {
    if (speech !== null && listeningRef.current) {
      speech.stop();
    }
  }, [speech]);

  return { ...state, start, stop };
}
