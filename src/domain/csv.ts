/**
 * CSV metni (ADR-033). Türkçe Excel sütunları noktalı virgülle ayırır; baştaki BOM, Türkçe
 * harflerin doğru açılmasını sağlar. Formül gibi başlayan hücrenin önüne tek tırnak konur ki
 * tablo programı not metnini formül olarak çalıştırmasın.
 */
const SEPARATOR = ';';
const BOM = '\uFEFF';

function cell(value: string): string {
  const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: readonly (readonly string[])[]): string {
  return BOM + rows.map((row) => row.map(cell).join(SEPARATOR) + '\r\n').join('');
}
