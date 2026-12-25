/** Çöp kutusu kuralları (BL-29, ADR-033). */

/** Silinen not bu kadar gün sonra kalıcı olarak silinir. */
export const TRASH_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;

/** Bu andan önce silinmiş notların süresi dolmuştur. */
export function trashCutoff(now: Date): string {
  return new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS).toISOString();
}

/** «12 gün sonra kalıcı silinir»; son günde «Bugün kalıcı silinir». */
export function trashRemainingLabel(trashedAt: string, now: Date): string {
  const end = Date.parse(trashedAt) + TRASH_RETENTION_DAYS * DAY_MS;
  const days = Math.floor((end - now.getTime()) / DAY_MS);
  return days <= 0 ? 'Bugün kalıcı silinir' : `${days} gün sonra kalıcı silinir`;
}
