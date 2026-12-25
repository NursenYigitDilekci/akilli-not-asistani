import { toCsv } from '../csv';

const body = (value: string) => toCsv([[value]]).slice(1, -2);

it('ayırıcı, tırnak ve satır sonu içeren hücre tırnaklanır', () => {
  expect(toCsv([['a', 'b']])).toBe('\uFEFFa;b\r\n');
  expect(body('süt; ekmek')).toBe('"süt; ekmek"');
  expect(body('"acil" iş')).toBe('"""acil"" iş"');
  expect(body('ilk\nikinci')).toBe('"ilk\nikinci"');
});

it('formül gibi başlayan metin formül olarak çalışmaz', () => {
  for (const text of ['=1+1', '+90', '- süt', '@ad', ' =1+1']) {
    expect(body(text)).toBe(`'${text}`);
  }
  expect(body('1-2')).toBe('1-2');
});
