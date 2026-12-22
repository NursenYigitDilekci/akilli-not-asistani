/** Kategori paletindeki renk sayısı (`src/ui/categoryColor.ts`); yalnız artırılabilir. */
export const CATEGORY_COLOR_COUNT = 8;

/**
 * Yeni kategoriye en az kullanılan rengi verir; eşitlikte sıradaki ilk renk. Böylece ilk
 * `CATEGORY_COLOR_COUNT` kategori birbirinden farklı renkte olur (ADR-027).
 */
export function pickColorIndex(used: readonly number[]): number {
  const counts = new Array<number>(CATEGORY_COLOR_COUNT).fill(0);
  for (const index of used) {
    counts[index % CATEGORY_COLOR_COUNT] += 1;
  }
  return counts.indexOf(Math.min(...counts));
}
