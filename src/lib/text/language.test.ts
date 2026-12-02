import { describe, expect, it } from 'vitest';
import { detectLanguage, showInCyrillic } from './language';

describe('detectLanguage', () => {
  it('recognises Serbian in Latin script, with or without diacritics', () => {
    expect(detectLanguage('Pasulj košta 500 dinara [3]. Uvek je na meniju.')).toBe('sr');
    expect(detectLanguage('Koliko kosta dostava?')).toBe('sr');
    expect(detectLanguage('Radimo od ponedeljka do petka od 11 do 19 časova.')).toBe('sr');
    expect(detectLanguage('Žao mi je, nemam taj podatak.')).toBe('sr');
  });

  it('recognises Serbian in Cyrillic', () => {
    expect(detectLanguage('Пасуљ кошта 500 динара.')).toBe('sr');
    expect(detectLanguage('Колико кошта SMS paket?')).toBe('sr');
  });

  it('recognises English that names a Serbian dish', () => {
    expect(detectLanguage('Bean soup (Pasulj) costs RSD 500 [3]. It is always on the menu.')).toBe('en');
    expect(detectLanguage('What is kobaja?')).toBe('en');
    expect(detectLanguage('Our „Gozba plate“ is served every day from 11:00.')).toBe('en');
    expect(detectLanguage('Welcome to Gozba! The daily offer is at the top of the site.')).toBe('en');
    expect(detectLanguage("We're open until 19:00; on Saturday (subotom) until 17:00.")).toBe('en');
  });

  it('recognises English that lists Serbian dishes without brackets', () => {
    expect(detectLanguage('We have ćevapi, pljeskavica, šopska salata and gibanica.')).toBe('en');
    expect(detectLanguage('Ćevapčići cost 1,200 RSD [3].')).toBe('en');
    expect(detectLanguage('Today we have sarma, čorba, punjena paprika, ražnjići and šopska salata.')).toBe('en');
    expect(detectLanguage('The ćevapi come with kajmak and lepinja.')).toBe('en');
  });

  it('still recognises Serbian that names dishes', () => {
    expect(detectLanguage('Imamo ćevape, pljeskavicu i šopsku salatu.')).toBe('sr');
    expect(detectLanguage('Ćevapčići koštaju 1.200 dinara [3].')).toBe('sr');
    expect(detectLanguage('Šopska salata i čorba.')).toBe('sr');
  });

  it('goes by the sentence, not by borrowed words, in a mixed text', () => {
    expect(detectLanguage('Naš AI chatbot radi 24/7 na vašem sajtu.')).toBe('sr');
    expect(detectLanguage('Pišite nam u chatu bilo kada, a za website pozovite.')).toBe('sr');
    expect(detectLanguage('The chatbot can answer in Serbian, na srpskom, and in English.')).toBe('en');
    expect(detectLanguage('Call us at 064 147 96 67 or write to info@gozba.rs.')).toBe('en');
  });

  it('says nothing when the text gives no sign', () => {
    expect(detectLanguage('')).toBeNull();
    expect(detectLanguage('Gozba')).toBeNull();
    expect(detectLanguage('064 147 96 67')).toBeNull();
    expect(detectLanguage('RSD 500 [3].')).toBeNull();
  });
});

describe('showInCyrillic', () => {
  it('writes a Serbian answer in Cyrillic on a Cyrillic page', () => {
    expect(showInCyrillic({ pageCyrillic: true, question: 'Koliko košta pasulj?', answer: 'Pasulj košta 500 dinara.' })).toBe(true);
    expect(showInCyrillic({ pageCyrillic: true, question: 'Колико кошта пасуљ?', answer: 'Pasulj košta 500 dinara.' })).toBe(true);
  });

  it('leaves an English answer that lists dishes readable on a Cyrillic page', () => {
    expect(
      showInCyrillic({
        pageCyrillic: true,
        question: 'What do you have today?',
        answer: 'We have ćevapi, pljeskavica, šopska salata and gibanica.',
      }),
    ).toBe(false);
  });

  it('leaves an English answer readable on a Cyrillic page', () => {
    expect(
      showInCyrillic({
        pageCyrillic: true,
        question: 'How much is the bean soup?',
        answer: 'Bean soup (Pasulj) costs RSD 500. You can chat with us here any time.',
      }),
    ).toBe(false);
  });

  it('follows a question written in Cyrillic on a Latin page', () => {
    expect(showInCyrillic({ pageCyrillic: false, question: 'Када радите?', answer: 'Radimo od 11 do 19 časova.' })).toBe(true);
    expect(showInCyrillic({ pageCyrillic: false, question: 'Kada radite?', answer: 'Radimo od 11 do 19 časova.' })).toBe(false);
  });

  it('decides by the question while the first words of the answer give no sign', () => {
    expect(showInCyrillic({ pageCyrillic: true, question: 'What does it cost?', answer: 'RSD 500' })).toBe(false);
    expect(showInCyrillic({ pageCyrillic: true, question: 'Колико кошта?', answer: 'Pasulj' })).toBe(true);
    expect(showInCyrillic({ pageCyrillic: true, question: 'Koliko košta?', answer: '' })).toBe(true);
  });
});
