import { INBOX_CATEGORY_ID } from '../data/schema';

/**
 * Ana ekran simgesine uzun basınca çıkan hızlı eylemler (BL-02, ADR-023). Her eylem uygulama içi
 * bir sayfayı açar; hiçbiri kendiliğinden not kaydetmez.
 */
export type QuickActionDef = {
  id: string;
  title: string;
  /** iOS yerleşik simge adı; Android'de varsayılan simge kullanılır. */
  icon: string;
  href: string;
};

export const QUICK_ACTIONS: readonly QuickActionDef[] = [
  { id: 'new-note', title: 'Yeni not', icon: 'compose', href: '/' },
  { id: 'search', title: 'Ara', icon: 'search', href: '/search' },
  { id: 'inbox', title: 'Kategorisiz notlar', icon: 'task', href: `/category/${INBOX_CATEGORY_ID}` },
];

/** Gelen eylemden gidilecek sayfa; tanınmayan eylem için null. */
export function quickActionHref(action: { id?: unknown; params?: unknown } | null | undefined) {
  if (action === null || action === undefined) {
    return null;
  }
  const known = QUICK_ACTIONS.find((item) => item.id === action.id);
  return known?.href ?? null;
}
