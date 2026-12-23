/**
 * İlk kullanım göstergeleri (ADR-030): «Başlarken» kartının adımları ve tek seferlik ipuçları.
 * Durum `app_settings`'te saklanır; kayıt yoksa kullanıcı yenidir.
 */

/** Kart bitti veya gizlendi. */
export const ONBOARDING_DONE_KEY = 'onboarding_done';

/** Kullanıcının dokunarak seçtiği hazır adlar; uygulama kendiliğinden kategori oluşturmaz (ADR-019). */
export const STARTER_CATEGORIES: readonly string[] = ['Market', 'İş', 'Ev', 'Sağlık', 'Fikirler'];

export const EXAMPLE_TEXT = 'Süt al, yarın faturayı öde, Zehra’ya mail at';

export type OnboardingStepId = 'account' | 'categories' | 'firstNote';

export type OnboardingStep = { id: OnboardingStepId; title: string; done: boolean };

export type OnboardingFacts = {
  /** Backend yapılandırılmışsa giriş ve onay gerekir; simülasyonda bu adım yoktur. */
  backend: boolean;
  signedIn: boolean;
  consented: boolean;
  hasCategory: boolean;
  hasInput: boolean;
};

export function onboardingSteps(facts: OnboardingFacts): OnboardingStep[] {
  const steps: OnboardingStep[] = [
    { id: 'categories', title: 'Kategorilerini seç', done: facts.hasCategory },
    { id: 'firstNote', title: 'İlk notunu yaz', done: facts.hasInput },
  ];
  return facts.backend
    ? [
        {
          id: 'account',
          title: 'Giriş yap ve AI onayını ver',
          done: facts.signedIn && facts.consented,
        },
        ...steps,
      ]
    : steps;
}

/** Yerinde, bir kez gösterilen ipuçları. */
export const HINTS = {
  sorted:
    'Yazdıkların ayrıldı: işler Yapılacaklar’da, diğerleri Notlar’da. Yanlış yere gideni aç, «Kategori» satırından değiştir.',
  inbox:
    'Uygun kategorisi bulunmayan notlar burada bekler. Notu açıp bir kategoriye taşıyabilirsin.',
  task: 'Bu işi belirli bir saatte hatırlamak istersen «Hatırlatma» satırına dokun.',
} as const;

export type HintId = keyof typeof HINTS;

export function hintSeenKey(id: HintId): string {
  return `hint_seen_${id}`;
}
