/**
 * Sunucu tarafı deterministik simülasyon (AI_ENGINE=mock). Gerçek AI DEĞİLDİR; yanıtta
 * `engine: "mock"` döner ve uygulama bunu «sunucu simülasyonu» olarak gösterir.
 *
 * Amaç: AI sağlayıcı hesabı/kredisi olmadan giriş, izinli hesap, ağ, zaman aşımı ve doğrulama
 * zincirini ücretsiz uçtan uca denemek (ADR-016).
 */
import type { ProcessRequest } from '../_shared/noteContract.ts';
import type { EngineResult, NoteEngine } from './handler.ts';

const SEPARATOR = /[,;\n]+|[.!?]+(?=\s|$)/;

function capitalizeFirst(text: string): string {
  return text.length === 0 ? text : text[0].toLocaleUpperCase('tr-TR') + text.slice(1);
}

/** Notta kategori adı geçen tek kategoriyi seçer; hiç/birden fazla eşleşmede null (Gelen Kutusu). */
function guessCategory(text: string, request: ProcessRequest): string | null {
  const words = new Set(text.toLocaleLowerCase('tr-TR').split(/[^\p{L}\p{N}]+/u));
  const matches = request.categories.filter((category) =>
    words.has(category.name.trim().toLocaleLowerCase('tr-TR')),
  );
  return matches.length === 1 ? matches[0].id : null;
}

export function mockRun(request: ProcessRequest): EngineResult {
  const parts = request.rawText
    .split(SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const texts = parts.length > 0 ? parts : [request.rawText.trim()];
  return {
    kind: 'ok',
    output: {
      notes: texts.map((text) => ({
        text: capitalizeFirst(text),
        categoryId: guessCategory(text, request),
      })),
    },
  };
}

export const mockEngine: NoteEngine = {
  name: 'mock',
  run: async (request) => mockRun(request),
};
