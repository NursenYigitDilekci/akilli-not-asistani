/** «9, 5» → «09:05». */
export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Saklanan sayıyı okur; tam sayı değilse veya aralık dışındaysa varsayılana döner. */
export function parseStoredInt(
  value: string | null,
  min: number,
  max: number,
  fallback: number,
): number {
  const parsed = value !== null && /^\d{1,2}$/.test(value) ? Number(value) : NaN;
  return parsed >= min && parsed <= max ? parsed : fallback;
}
