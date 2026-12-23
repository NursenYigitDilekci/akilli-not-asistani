import { validateCategoryName } from '../categoryName';
import { onboardingSteps, STARTER_CATEGORIES } from '../onboarding';

const NEW_USER = {
  backend: true,
  signedIn: false,
  consented: false,
  hasCategory: false,
  hasInput: false,
};

describe('onboardingSteps (ADR-030)', () => {
  it('sunucu varsa giriş ve onay ilk adımdır; ikisi de gerekir', () => {
    expect(onboardingSteps(NEW_USER).map((step) => step.id)).toEqual([
      'account',
      'categories',
      'firstNote',
    ]);
    expect(onboardingSteps({ ...NEW_USER, signedIn: true })[0].done).toBe(false);
    expect(onboardingSteps({ ...NEW_USER, signedIn: true, consented: true })[0].done).toBe(true);
  });

  it('simülasyonda giriş adımı yoktur', () => {
    expect(onboardingSteps({ ...NEW_USER, backend: false }).map((step) => step.id)).toEqual([
      'categories',
      'firstNote',
    ]);
  });
});

it('hazır kategori adları geçerli ve birbirinden farklıdır', () => {
  const keys = STARTER_CATEGORIES.map((name) => {
    const result = validateCategoryName(name);
    return result.ok ? result.key : null;
  });
  expect(keys).not.toContain(null);
  expect(new Set(keys).size).toBe(STARTER_CATEGORIES.length);
});
