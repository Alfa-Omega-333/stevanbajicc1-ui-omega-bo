import { describe, expect, it } from 'vitest';
import { isMostlyCyrillic, toCyrillic } from './cyrillic';

describe('toCyrillic', () => {
  it('writes Serbian words in Cyrillic, with lj, nj and dž as single letters', () => {
    expect(toCyrillic('Ljubazno pitanje o džemperu, Njegoš i čaša žute boje')).toBe('Љубазно питање о џемперу, Његош и чаша жуте боје');
  });

  it('keeps product and company names as they are written', () => {
    expect(toCyrillic('Pišite nam na Viber, Instagram i Google su u paketu, a ChatGPT nije.')).toBe(
      'Пишите нам на Viber, Instagram и Google су у пакету, а ChatGPT није.',
    );
  });

  it('keeps web addresses, e-mail addresses and numbers', () => {
    expect(toCyrillic('Pišite na alfaomegaaa333@gmail.com ili https://alfaiomega.pages.dev/en/ ili +381 62 962 7843.')).toBe(
      'Пишите на alfaomegaaa333@gmail.com или https://alfaiomega.pages.dev/en/ или +381 62 962 7843.',
    );
    expect(toCyrillic('Sajt je alfaiomega.pages.dev.')).toBe('Сајт је alfaiomega.pages.dev.');
  });

  it('keeps the hour mark and words that are not Serbian', () => {
    expect(toCyrillic('Radimo do 20 h, 490 € mesečno, widget je brz.')).toBe('Радимо до 20 h, 490 € месечно, widget је брз.');
    // "ch" is never Serbian Latin; written as Cyrillic it became "цхату".
    expect(toCyrillic('Pišite u chatu ili pozovite.')).toBe('Пишите у chatu или позовите.');
  });

  it('keeps account names and more web addresses as they are written', () => {
    expect(toCyrillic('Pratite nas na @gozba.vrbas.')).toBe('Пратите нас на @gozba.vrbas.');
    expect(toCyrillic('Pišite na info@gozba.rs ili posetite gozba.me i omega.ai/cene.')).toBe(
      'Пишите на info@gozba.rs или посетите gozba.me и omega.ai/cene.',
    );
  });

  it('leaves text that is already Cyrillic alone and keeps source marks', () => {
    expect(toCyrillic('Цена је 49 € [1].')).toBe('Цена је 49 € [1].');
    expect(toCyrillic('Cena je 49 € [12].')).toBe('Цена је 49 € [12].');
  });
});

describe('isMostlyCyrillic', () => {
  it('tells a Cyrillic question from a Latin or English one', () => {
    expect(isMostlyCyrillic('Колико кошта пасуљ?')).toBe(true);
    expect(isMostlyCyrillic('Колико кошта SMS paket?')).toBe(true);
    expect(isMostlyCyrillic('Koliko košta pasulj?')).toBe(false);
    expect(isMostlyCyrillic('How much is delivery?')).toBe(false);
    expect(isMostlyCyrillic('')).toBe(false);
  });
});
