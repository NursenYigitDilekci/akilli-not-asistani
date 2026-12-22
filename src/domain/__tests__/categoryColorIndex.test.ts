import { CATEGORY_COLOR_COUNT, pickColorIndex } from '../categoryColorIndex';

describe('pickColorIndex', () => {
  it('ilk kategoriler birbirinden farklı renk alır', () => {
    const used: number[] = [];
    for (let i = 0; i < CATEGORY_COLOR_COUNT; i++) {
      used.push(pickColorIndex(used));
    }
    expect(new Set(used).size).toBe(CATEGORY_COLOR_COUNT);
  });

  it('silinen kategorinin rengi yeniden kullanılır', () => {
    expect(pickColorIndex([0, 2, 3])).toBe(1);
  });

  it('palet dolunca en az kullanılan rengi seçer', () => {
    expect(pickColorIndex([0, 1, 2, 3, 4, 5, 6, 7, 0, 1])).toBe(2);
  });
});
