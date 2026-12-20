import * as QuickActions from 'expo-quick-actions';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { QUICK_ACTIONS, quickActionHref } from './quickActions';

/** Soğuk açılıştaki eylem yalnız bir kez işlenir. */
let initialHandled = false;

function open(href: string | null) {
  if (href === null || href === '/') {
    return; // Yeni not: ana ekran zaten açık, yazı alanı odakta.
  }
  // Gezinme, yığın hazır olduktan sonra yapılır.
  setTimeout(() => router.push(href as never), 0);
}

/**
 * Hızlı eylemleri kaydeder ve seçileni açar (BL-02). Expo Go'da yerel modül yoksa sessizce hiçbir
 * şey yapmaz (paket bunu kendisi denetler).
 */
export function useQuickActions() {
  useEffect(() => {
    void QuickActions.setItems(
      QUICK_ACTIONS.map(({ id, title, icon, href }) => ({ id, title, icon, params: { href } })),
    ).catch(() => undefined);

    if (!initialHandled) {
      initialHandled = true;
      open(quickActionHref(QuickActions.initial));
    }
    const subscription = QuickActions.addListener((action) => open(quickActionHref(action)));
    return () => subscription?.remove();
  }, []);
}
