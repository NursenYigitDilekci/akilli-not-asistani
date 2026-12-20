/**
 * AI doğruluk seti puanlaması (BL-16). Bilerek hiçbir şey import etmez: hem Jest'te hem düz
 * Node'da (`node scripts/aiEval/run.mts`) çalışır.
 */

export type ExpectedNote = {
  /** Not metninde geçmesi gereken parça (Türkçe küçük harfle karşılaştırılır). */
  match: string;
  /** Beklenen kategori kimliği; `null` = Gelen Kutusu; verilmezse kontrol edilmez. */
  category?: string | null;
  kind?: 'note' | 'task';
  /** `YYYY-MM-DD` veya `null`; verilmezse kontrol edilmez. */
  dueDate?: string | null;
};

export type EvalCase = {
  id: string;
  input: string;
  expected: ExpectedNote[];
};

export type ActualNote = {
  text: string;
  categoryId: string | null;
  kind?: string;
  dueDate?: string | null;
};

export type CaseScore = {
  id: string;
  countOk: boolean;
  checks: number;
  passed: number;
  problems: string[];
};

function lower(value: string): string {
  return value.normalize('NFC').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
}

/** Bir örneğin sonucunu puanlar: not sayısı, her beklenen notun varlığı, kategori, tür, tarih. */
export function scoreCase(testCase: EvalCase, actual: readonly ActualNote[]): CaseScore {
  const problems: string[] = [];
  let checks = 1;
  let passed = 0;
  const countOk = actual.length === testCase.expected.length;
  if (countOk) {
    passed += 1;
  } else {
    problems.push(`not sayısı ${actual.length}, beklenen ${testCase.expected.length}`);
  }

  const used = new Set<number>();
  for (const expected of testCase.expected) {
    checks += 1;
    const index = actual.findIndex(
      (note, i) => !used.has(i) && lower(note.text).includes(lower(expected.match)),
    );
    if (index === -1) {
      problems.push(`«${expected.match}» bulunamadı`);
      checks += [expected.category, expected.kind, expected.dueDate].filter((v) => v !== undefined)
        .length;
      continue;
    }
    used.add(index);
    passed += 1;
    const note = actual[index];
    const compare = (label: string, want: unknown, got: unknown) => {
      if (want === undefined) {
        return;
      }
      checks += 1;
      if (want === got) {
        passed += 1;
      } else {
        problems.push(`«${expected.match}» ${label}: ${String(got)}, beklenen ${String(want)}`);
      }
    };
    compare('kategori', expected.category, note.categoryId);
    compare('tür', expected.kind, note.kind ?? 'note');
    compare('tarih', expected.dueDate, note.dueDate ?? null);
  }
  return { id: testCase.id, countOk, checks, passed, problems };
}

export type Summary = { cases: number; casesPerfect: number; checks: number; passed: number };

export function summarize(scores: readonly CaseScore[]): Summary {
  return {
    cases: scores.length,
    casesPerfect: scores.filter((s) => s.problems.length === 0).length,
    checks: scores.reduce((sum, s) => sum + s.checks, 0),
    passed: scores.reduce((sum, s) => sum + s.passed, 0),
  };
}
