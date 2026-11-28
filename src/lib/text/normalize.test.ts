import { describe, expect, it } from 'vitest';
import { foldText, stem, tokenize } from './normalize';

describe('foldText', () => {
  it('removes Serbian Latin diacritics', () => {
    expect(foldText('Šišanje i žuta četka, ćao Đorđe')).toBe('sisanje i zuta cetka, cao djordje');
  });

  it('transliterates Serbian Cyrillic to the same folded Latin form', () => {
    expect(foldText('Шишање и цена')).toBe(foldText('Šišanje i cena'));
    expect(foldText('Љубав, Његош, Џак, Ђак')).toBe('ljubav, njegos, dzak, djak');
  });
});

describe('tokenize', () => {
  it('splits on punctuation and drops one-letter and stop words', () => {
    expect(tokenize('Koja je cena šišanja u salonu?')).toEqual(['cena', 'sisanja', 'salonu']);
  });

  it('drops question words, which say nothing about the topic', () => {
    expect(tokenize('Koliko košta i kada radite?')).toEqual(['kosta', 'radite']);
    expect(tokenize('How much does it cost?')).toEqual(['much', 'cost']);
  });

  it('keeps numbers and mixed tokens', () => {
    expect(tokenize('Radimo od 9 do 17h, tel 064-123')).toEqual(['radimo', '9', '17h', 'tel', '064', '123']);
  });
});

describe('stem', () => {
  it('maps common Serbian case endings of one word to one stem', () => {
    const forms = ['cena', 'cene', 'cenu', 'ceni', 'cenom'].map(stem);
    expect(new Set(forms).size).toBe(1);
  });

  it('maps plural and case forms of a longer noun to one stem', () => {
    const forms = ['termin', 'termina', 'terminu', 'termini', 'terminima'].map(stem);
    expect(new Set(forms).size).toBe(1);
  });

  it('maps the persons of a verb to one stem', () => {
    const forms = ['radim', 'radimo', 'radite', 'radi'].map(stem);
    expect(new Set(forms).size).toBe(1);
  });

  it('leaves short tokens and numbers unchanged', () => {
    expect(stem('pon')).toBe('pon');
    expect(stem('1500')).toBe('1500');
  });
});
