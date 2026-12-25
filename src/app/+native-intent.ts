import { captureRedirect } from '../shortcuts/capture';

/** Uygulamayı açan bağlantı, expo-router yolu çözmeden önce buradan geçer (ADR-023). */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return captureRedirect(path) ?? path;
}
