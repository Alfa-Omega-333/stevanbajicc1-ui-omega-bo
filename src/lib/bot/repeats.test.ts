import { describe, expect, it } from 'vitest';
import { createRepeatFilter } from './repeats';

describe('createRepeatFilter', () => {
  it('passes a single step through unchanged, sentence by sentence', () => {
    const filter = createRepeatFilter();
    filter.nextStep();
    expect(filter.push('Radimo od 9')).toBe('');
    expect(filter.push(' do 17. Subotom')).toBe('Radimo od 9 do 17. ');
    expect(filter.flush()).toBe('Subotom');
  });

  it('drops an answer that a later step writes again after a tool call', () => {
    const filter = createRepeatFilter();
    filter.nextStep();
    expect(filter.push('Dostava u Kuli je 200 RSD [3]. ')).toBe('Dostava u Kuli je 200 RSD [3]. ');
    expect(filter.flush()).toBe('');
    filter.nextStep();
    expect(filter.push('Dostava u Kuli je 200 RSD [3]. ')).toBe('');
    expect(filter.flush()).toBe('');
  });

  it('keeps what is new in the later step and drops only the repeated sentences', () => {
    const filter = createRepeatFilter();
    filter.nextStep();
    filter.push('Pasulj košta 450 RSD [2]. ');
    filter.flush();
    filter.nextStep();
    expect(filter.push('Pasulj košta 450 RSD [2][5]. Manja porcija je 350 RSD [5]. ')).toBe(
      'Manja porcija je 350 RSD [5]. ',
    );
  });

  it('treats the same sentence in Cyrillic, without diacritics or with other punctuation as a repeat', () => {
    const filter = createRepeatFilter();
    filter.nextStep();
    filter.push('Пасуљ кошта 450 динара.');
    filter.flush();
    filter.nextStep();
    expect(filter.push('Pasulj kosta 450 dinara! ')).toBe('');
  });

  it('keeps a sentence the model repeats within one step', () => {
    const filter = createRepeatFilter();
    filter.nextStep();
    expect(filter.push('Hvala. Hvala. ')).toBe('Hvala. Hvala. ');
  });
});
