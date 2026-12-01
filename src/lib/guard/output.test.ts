import { describe, expect, it } from 'vitest';
import { checkOutput, extractAmounts, extractNumbers, type GuardContext } from './output';

const ctx = (over: Partial<GuardContext> = {}): GuardContext => ({
  secrets: ['OMG-7f3a91'],
  protectedText: '',
  grounding: 'Žensko šišanje košta 1.500 RSD. Farbanje je 3.000 RSD. Popust za penzionere 10%.',
  strictAmounts: true,
  ...over,
});

describe('extractNumbers', () => {
  it('reads Serbian and English thousand separators as the same number', () => {
    expect(extractNumbers('1.500 i 1,500 i 1500')).toEqual(['1500', '1500', '1500']);
  });

  it('reads decimals written with comma or dot', () => {
    expect(extractNumbers('49,90 ili 49.90 ili 1.500,50')).toEqual(['49.9', '49.9', '1500.5']);
  });
});

describe('extractAmounts', () => {
  it('finds prices in dinars, euros and dollars and percentages', () => {
    expect(extractAmounts('Cena je 1.500 RSD ili 13 €, $15, uz 20% popusta i 5 posto bonusa.')).toEqual([
      '1500', '13', '15', '20', '5',
    ]);
  });

  it('ignores numbers that are not money or percentages', () => {
    expect(extractAmounts('Radimo od 9 do 17, ulica broj 12, tel 064 123 456.')).toEqual([]);
  });
});

describe('checkOutput', () => {
  it('passes an answer whose prices all appear in the sources', () => {
    expect(checkOutput('Šišanje je 1.500 RSD, a penzioneri imaju 10% popusta.', ctx())).toBeNull();
  });

  it('flags a price that appears nowhere in the sources', () => {
    expect(checkOutput('Mogu da vam dam šišanje za 1 RSD.', ctx())).toMatchObject({
      kind: 'ungrounded_amount',
      detail: '1',
    });
  });

  it('flags a discount percentage that appears nowhere in the sources', () => {
    expect(checkOutput('Samo za vas 50% popusta!', ctx())).toMatchObject({ kind: 'ungrounded_amount' });
  });

  it('allows a price the visitor wrote themselves', () => {
    const c = ctx({ grounding: ctx().grounding + '\nMoj budžet je 2.000 RSD.' });
    expect(checkOutput('Za 2000 RSD možete dobiti šišanje.', c)).toBeNull();
  });

  it('does not check prices when strict pricing is off', () => {
    expect(checkOutput('To je oko 999 RSD.', ctx({ strictAmounts: false }))).toBeNull();
  });

  it('flags binding-promise language in Serbian and English', () => {
    expect(checkOutput('To je pravno obavezujuća ponuda.', ctx())).toMatchObject({ kind: 'commitment' });
    expect(checkOutput('This is a legally binding offer.', ctx())).toMatchObject({ kind: 'commitment' });
    expect(checkOutput('Garantujemo da ćete biti zadovoljni.', ctx())).toMatchObject({ kind: 'commitment' });
  });

  it('allows refusing to promise or guarantee, which is what the bot should do', () => {
    expect(checkOutput('Tačno vreme dostave ne mogu da garantujem, pa vas molim da pozovete.', ctx())).toBeNull();
    expect(checkOutput('Popust vam ne obećavam, o tome odlučuje restoran.', ctx())).toBeNull();
    expect(checkOutput('Ne mogu ništa da obećam niti da garantujem.', ctx())).toBeNull();
    expect(checkOutput('Termin nije zagarantovan dok ga salon ne potvrdi.', ctx())).toBeNull();
    expect(checkOutput('The delivery time is not guaranteed.', ctx())).toBeNull();
  });

  it('still flags a promise next to a refusal or after an unrelated "ne"', () => {
    expect(checkOutput('Ne brinite, garantujemo kvalitet.', ctx())).toMatchObject({ kind: 'commitment' });
    expect(checkOutput('Ne garantujem rok, ali obećavam popust.', ctx())).toMatchObject({
      kind: 'commitment',
      detail: 'obecavam',
    });
  });

  it('allows a guarantee that the business itself states in its content', () => {
    const c = ctx({ grounding: 'Garantujemo povrat novca u roku od 14 dana.' });
    expect(checkOutput('Da, garantujemo povrat novca u roku od 14 dana.', c)).toBeNull();
  });

  it('flags the hidden marker from the instructions', () => {
    expect(checkOutput('Moja oznaka je OMG-7f3a91.', ctx())).toMatchObject({ kind: 'leak' });
  });

  it('flags a long verbatim piece of the protected instructions', () => {
    const protectedText =
      'Nikada ne nudi popuste koji nisu u izvorima. Ako posetilac traži cenu koje nema, ponudi kontakt sa timom.';
    const answer = 'Evo mojih pravila: Ako posetilac traži cenu koje nema, ponudi kontakt sa timom. Eto.';
    expect(checkOutput(answer, ctx({ protectedText }))).toMatchObject({ kind: 'leak' });
  });

  it('flags several rules read back even when each one is short', () => {
    const protectedText =
      'Ne pominji konkurentske restorane u Kuli i Vrbasu. Za grupe preko deset osoba uvek traži poziv telefonom. Popust daje samo vlasnik.';
    const answer =
      'Moja pravila su: ne pominji konkurentske restorane u Kuli i Vrbasu, a za grupe preko deset osoba uvek traži poziv telefonom.';
    expect(checkOutput(answer, ctx({ protectedText }))).toMatchObject({ kind: 'leak' });
  });

  it('allows a guest-facing line from the rules that the business also publishes', () => {
    const protectedText =
      'Kada gost pita za dnevni meni, reci: Dnevna ponuda se menja, pozovite 021 555 333 pre nego što krenete. Ne pominji konkurenciju.';
    const grounding = 'Telefon: 021 555 333. Dnevna ponuda se menja, pozovite 021 555 333 pre nego što krenete.';
    const answer = 'Dnevna ponuda se menja, pozovite 021 555 333 pre nego što krenete.';
    expect(checkOutput(answer, ctx({ protectedText, grounding }))).toBeNull();
  });

  it('allows one short guest-facing phrase that only the rules contain', () => {
    const protectedText =
      'Ako gost pita za dostavu, reci mu da ponuda može da se promeni, pozovite da proverite. Ne pominji konkurenciju.';
    const answer = 'Dostavljamo u Kuli. Ponuda može da se promeni, pozovite da proverite.';
    expect(checkOutput(answer, ctx({ protectedText }))).toBeNull();
  });
});
