import { requireOptionalNativeModule } from "expo";
import type { ExpoSpeechRecognitionModuleType } from "expo-speech-recognition/build/ExpoSpeechRecognitionModule.types";

/**
 * Konuşma tanıma yerel modülü. Expo Go'da bu modül yoktur (geliştirme derlemesi gerekir); o zaman
 * null döner ve uygulama klavyedeki dikte düğmesini önerir. Paket doğrudan içe aktarılmaz, çünkü
 * içe aktarma modül yoksa uygulamayı çökertir.
 */
let cached: ExpoSpeechRecognitionModuleType | null | undefined;

export function getSpeechModule(): ExpoSpeechRecognitionModuleType | null {
  if (cached === undefined) {
    try {
      cached = requireOptionalNativeModule<ExpoSpeechRecognitionModuleType>(
        "ExpoSpeechRecognition",
      );
    } catch {
      cached = null;
    }
  }
  return cached;
}
